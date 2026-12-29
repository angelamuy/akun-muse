import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import {
  DEFAULT_MUSE_URL,
  MAX_PROFILES,
  RETENTION_DETAILS_DAYS,
  SCHEMA_VERSION
} from '../../shared/constants'
import { createDefaultSettings, settingsSchema } from '../../shared/schemas'
import { computeRemainingPct } from '../../shared/quota-engine'
import type {
  ActivityEvent,
  AppDraft,
  AppSettings,
  AuthState,
  BackupRecord,
  DownloadState,
  JobState,
  LimitTransition,
  MediaItem,
  ProfileRecord,
  QuotaObservation,
  QuotaStatus,
  QuotaType,
  RecordObservationInput,
  SaveDraftInput,
  StartJobInput,
  VideoJob
} from '../../shared/types'
import { protectLocalString, unprotectLocalString, type DpapiProvider } from '../core/crypto-helper'

export interface WindowStateRecord {
  x: number | null
  y: number | null
  width: number
  height: number
  isMaximized: boolean
}

export interface DatabaseOpenResult {
  corrupted: boolean
  corruptReason: string | null
  hadUncleanShutdown: boolean
}

const ACTIVE_JOB_STATES_SQL = `('sending', 'processing', 'needs_action', 'uncertain')`
const DAY_MS = 24 * 60 * 60_000

/**
 * DT-01 / AR-01 / AR-03: Penyimpanan utama berbasis SQLite bawaan Node 24 (`node:sqlite`),
 * WAL mode, transaksi ketat, zero native C++ dependency.
 */
export class AppDatabase {
  readonly dbPath: string
  private db: DatabaseSync | null = null
  private dpapi: DpapiProvider | null
  private corrupted = false
  private corruptReason: string | null = null
  private hadUncleanShutdown = false

  constructor(dbPath: string, opts?: { dpapi?: DpapiProvider | null }) {
    this.dbPath = dbPath
    this.dpapi = opts?.dpapi ?? null
  }

  open(): DatabaseOpenResult {
    mkdirSync(path.dirname(this.dbPath), { recursive: true })
    const existed = existsSync(this.dbPath)
    let db: DatabaseSync
    try {
      db = new DatabaseSync(this.dbPath)
      if (existed) {
        const check = db.prepare('PRAGMA quick_check').get() as { quick_check?: string } | undefined
        if (check?.quick_check !== 'ok') {
          db.close()
          this.corrupted = true
          this.corruptReason = `Pemeriksaan integritas gagal: ${check?.quick_check ?? 'tidak diketahui'}`
          return { corrupted: true, corruptReason: this.corruptReason, hadUncleanShutdown: false }
        }
      }
      db.exec('PRAGMA journal_mode = WAL;')
      db.exec('PRAGMA foreign_keys = ON;')
      this.db = db
      this.migrate()

      const prevClean = this.getMeta('clean_shutdown')
      this.hadUncleanShutdown = prevClean === '0'
      this.setMeta('clean_shutdown', '0')
      this.setMeta('session_started_at', String(Date.now()))

      return { corrupted: false, corruptReason: null, hadUncleanShutdown: this.hadUncleanShutdown }
    } catch (err) {
      this.corrupted = true
      this.corruptReason = err instanceof Error ? err.message : String(err)
      this.db = null
      return { corrupted: true, corruptReason: this.corruptReason, hadUncleanShutdown: false }
    }
  }

  isCorrupted(): boolean {
    return this.corrupted
  }

  getCorruptReason(): string | null {
    return this.corruptReason
  }

  getHadUncleanShutdown(): boolean {
    return this.hadUncleanShutdown
  }

  close(markCleanShutdown = true): void {
    if (!this.db) return
    try {
      if (markCleanShutdown) this.setMeta('clean_shutdown', '1')
    } catch {
      // ignore
    }
    try {
      this.db.close()
    } catch {
      // ignore
    }
    this.db = null
  }

  private conn(): DatabaseSync {
    if (!this.db) throw new Error('Basis data belum dibuka atau sedang dalam mode pemulihan')
    return this.db
  }

  private tx<T>(fn: () => T): T {
    const db = this.conn()
    db.exec('BEGIN IMMEDIATE')
    try {
      const result = fn()
      db.exec('COMMIT')
      return result
    } catch (err) {
      try {
        db.exec('ROLLBACK')
      } catch {
        // ignore rollback error
      }
      throw err
    }
  }

  private migrate(): void {
    const db = this.conn()
    db.exec(`
      CREATE TABLE IF NOT EXISTS meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS settings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        json TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS window_state (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        x INTEGER,
        y INTEGER,
        width INTEGER NOT NULL,
        height INTEGER NOT NULL,
        is_maximized INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS profiles (
        id TEXT PRIMARY KEY,
        alias TEXT NOT NULL COLLATE NOCASE UNIQUE,
        avatar_color TEXT NOT NULL,
        icon TEXT NOT NULL DEFAULT 'initials',
        sort_order INTEGER NOT NULL DEFAULT 0,
        last_url TEXT NOT NULL,
        zoom_factor REAL NOT NULL DEFAULT 1,
        auth_state TEXT NOT NULL DEFAULT 'login_required',
        auth_checked_at INTEGER,
        session_epoch INTEGER NOT NULL DEFAULT 1,
        last_used_at INTEGER,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        source_legacy_id TEXT UNIQUE
      );

      CREATE TABLE IF NOT EXISTS quota_observations (
        id TEXT PRIMARY KEY,
        profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        quota_type TEXT NOT NULL,
        status TEXT NOT NULL,
        remaining_pct REAL,
        used_value REAL,
        capacity_value REAL,
        unit TEXT,
        period_rule TEXT,
        plan_name TEXT,
        official_reset_at_utc INTEGER,
        time_zone TEXT,
        observed_at_utc INTEGER NOT NULL,
        valid_until_utc INTEGER,
        source TEXT NOT NULL,
        rule_version INTEGER NOT NULL DEFAULT 1,
        quality TEXT NOT NULL DEFAULT 'valid',
        seq INTEGER NOT NULL,
        session_epoch INTEGER NOT NULL,
        conflict INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS idx_obs_profile_type_time
        ON quota_observations(profile_id, quota_type, observed_at_utc DESC, seq DESC);

      CREATE TABLE IF NOT EXISTS limit_transitions (
        id TEXT PRIMARY KEY,
        profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        quota_type TEXT NOT NULL,
        from_state TEXT NOT NULL,
        to_state TEXT NOT NULL,
        service_time_utc INTEGER,
        observed_at_utc INTEGER NOT NULL,
        uncertainty_start_utc INTEGER,
        uncertainty_end_utc INTEGER,
        plan_name TEXT,
        period_rule TEXT,
        time_zone TEXT,
        schedule_group TEXT,
        is_shared_schedule INTEGER NOT NULL DEFAULT 0,
        cycle_key TEXT NOT NULL,
        sample_quality TEXT NOT NULL DEFAULT 'valid'
      );
      CREATE INDEX IF NOT EXISTS idx_tr_profile_type_time
        ON limit_transitions(profile_id, quota_type, observed_at_utc DESC);

      CREATE TABLE IF NOT EXISTS monthly_summaries (
        month_key TEXT NOT NULL,
        profile_id TEXT NOT NULL,
        quota_type TEXT NOT NULL,
        limit_count INTEGER NOT NULL DEFAULT 0,
        recovery_count INTEGER NOT NULL DEFAULT 0,
        obs_count INTEGER NOT NULL DEFAULT 0,
        last_remaining_pct REAL,
        PRIMARY KEY (month_key, profile_id, quota_type)
      );

      CREATE TABLE IF NOT EXISTS media (
        id TEXT PRIMARY KEY,
        profile_id TEXT,
        detached_from_alias TEXT,
        job_id TEXT,
        relative_path TEXT NOT NULL,
        original_name TEXT NOT NULL,
        mime_type TEXT,
        size_bytes INTEGER NOT NULL,
        sha256 TEXT NOT NULL,
        download_state TEXT NOT NULL,
        created_at_utc INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS jobs (
        id TEXT PRIMARY KEY,
        attempt_id TEXT NOT NULL UNIQUE,
        profile_id TEXT NOT NULL,
        title TEXT NOT NULL,
        prompt_summary TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL,
        download_state TEXT NOT NULL DEFAULT 'not_local',
        needs_page INTEGER NOT NULL DEFAULT 1,
        server_independent INTEGER NOT NULL DEFAULT 0,
        external_job_ref TEXT,
        result_url TEXT,
        media_id TEXT,
        failure_reason TEXT,
        supersedes_job_id TEXT,
        duplicate_warning INTEGER NOT NULL DEFAULT 0,
        created_at_utc INTEGER NOT NULL,
        updated_at_utc INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_jobs_profile_status ON jobs(profile_id, status);

      CREATE TABLE IF NOT EXISTS drafts (
        id TEXT PRIMARY KEY,
        profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        encrypted_content TEXT NOT NULL,
        attachment_media_ids TEXT NOT NULL DEFAULT '[]',
        source_context_info TEXT,
        version INTEGER NOT NULL DEFAULT 1,
        updated_at_utc INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS activities (
        id TEXT PRIMARY KEY,
        profile_id TEXT,
        event_type TEXT NOT NULL,
        dedup_key TEXT NOT NULL,
        title TEXT NOT NULL,
        detail TEXT NOT NULL,
        action_label TEXT,
        action_target_json TEXT,
        is_open INTEGER NOT NULL DEFAULT 1,
        created_at_utc INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS notif_dedup (
        dedup_key TEXT NOT NULL,
        channel TEXT NOT NULL,
        sent_at_utc INTEGER NOT NULL,
        PRIMARY KEY (dedup_key, channel)
      );

      CREATE TABLE IF NOT EXISTS backups (
        id TEXT PRIMARY KEY,
        file_path TEXT NOT NULL,
        kind TEXT NOT NULL,
        schema_version INTEGER NOT NULL,
        sha256 TEXT NOT NULL,
        scope_json TEXT NOT NULL,
        encrypted INTEGER NOT NULL DEFAULT 0,
        verified INTEGER NOT NULL DEFAULT 1,
        pinned_for_update INTEGER NOT NULL DEFAULT 0,
        created_at_utc INTEGER NOT NULL
      );
    `)

    if (!this.getMeta('schema_version')) {
      this.setMeta('schema_version', String(SCHEMA_VERSION))
    }
    const existingSettings = db.prepare('SELECT json FROM settings WHERE id = 1').get()
    if (!existingSettings) {
      db.prepare('INSERT INTO settings (id, json) VALUES (1, ?)').run(JSON.stringify(createDefaultSettings()))
    }
  }

  // -------------------------------------------------------------------------
  // Meta & Settings
  // -------------------------------------------------------------------------

  getMeta(key: string): string | null {
    const row = this.conn().prepare('SELECT value FROM meta WHERE key = ?').get(key) as { value?: string } | undefined
    return row?.value ?? null
  }

  setMeta(key: string, value: string): void {
    this.conn()
      .prepare('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .run(key, value)
  }

  getSettings(): AppSettings {
    const row = this.conn().prepare('SELECT json FROM settings WHERE id = 1').get() as { json?: string } | undefined
    if (!row?.json) return createDefaultSettings()
    try {
      return settingsSchema.parse(JSON.parse(row.json))
    } catch {
      return createDefaultSettings()
    }
  }

  updateSettings(patch: Partial<AppSettings>): AppSettings {
    const next = settingsSchema.parse({ ...this.getSettings(), ...patch })
    this.conn().prepare('UPDATE settings SET json = ? WHERE id = 1').run(JSON.stringify(next))
    return next
  }

  getWindowState(): WindowStateRecord | null {
    const row = this.conn().prepare('SELECT * FROM window_state WHERE id = 1').get() as
      | { x: number | null; y: number | null; width: number; height: number; is_maximized: number }
      | undefined
    if (!row) return null
    return {
      x: row.x,
      y: row.y,
      width: row.width,
      height: row.height,
      isMaximized: Boolean(row.is_maximized)
    }
  }

  setWindowState(st: WindowStateRecord): void {
    this.conn()
      .prepare(
        `INSERT INTO window_state (id, x, y, width, height, is_maximized)
         VALUES (1, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET x=excluded.x, y=excluded.y, width=excluded.width, height=excluded.height, is_maximized=excluded.is_maximized`
      )
      .run(st.x, st.y, st.width, st.height, st.isMaximized ? 1 : 0)
  }

  // -------------------------------------------------------------------------
  // Profiles (AK-01..06)
  // -------------------------------------------------------------------------

  private mapProfile(row: Record<string, unknown>): ProfileRecord {
    return {
      id: String(row.id),
      alias: String(row.alias),
      avatarColor: String(row.avatar_color),
      icon: String(row.icon) as ProfileRecord['icon'],
      sortOrder: Number(row.sort_order),
      lastUrl: String(row.last_url),
      zoomFactor: Number(row.zoom_factor),
      authState: String(row.auth_state) as AuthState,
      authCheckedAtUtc: row.auth_checked_at === null ? null : Number(row.auth_checked_at),
      sessionEpoch: Number(row.session_epoch),
      lastUsedAtUtc: row.last_used_at === null ? null : Number(row.last_used_at),
      createdAtUtc: Number(row.created_at),
      updatedAtUtc: Number(row.updated_at),
      sourceLegacyId: row.source_legacy_id === null ? null : String(row.source_legacy_id)
    }
  }

  listProfiles(): ProfileRecord[] {
    const rows = this.conn()
      .prepare('SELECT * FROM profiles ORDER BY sort_order ASC, created_at ASC')
      .all() as Array<Record<string, unknown>>
    return rows.map((r) => this.mapProfile(r))
  }

  getProfile(id: string): ProfileRecord | null {
    const row = this.conn().prepare('SELECT * FROM profiles WHERE id = ?').get(id) as Record<string, unknown> | undefined
    return row ? this.mapProfile(row) : null
  }

  /**
   * AK-01 & AK-02: Transaksi atomik menegakkan batas maksimal 20 profil
   * dan keunikan alias tanpa membedakan kapital.
   */
  createProfileTransactional(input: {
    alias: string
    avatarColor: string
    icon: ProfileRecord['icon']
    lastUrl?: string
    zoomFactor?: number
    authState?: AuthState
    sourceLegacyId?: string | null
    nowUtc?: number
  }): ProfileRecord {
    const alias = input.alias.trim()
    if (alias.length < 1 || alias.length > 50) {
      throw new Error('Alias wajib 1–50 karakter')
    }
    const now = input.nowUtc ?? Date.now()
    return this.tx(() => {
      const db = this.conn()
      if (input.sourceLegacyId) {
        const dupLegacy = db
          .prepare('SELECT * FROM profiles WHERE source_legacy_id = ?')
          .get(input.sourceLegacyId) as Record<string, unknown> | undefined
        if (dupLegacy) return this.mapProfile(dupLegacy)
      }

      const countRow = db.prepare('SELECT COUNT(*) AS cnt FROM profiles').get() as { cnt: number }
      if (countRow.cnt >= MAX_PROFILES) {
        throw new Error(`Batas maksimal ${MAX_PROFILES} profil dalam satu grup telah tercapai`)
      }

      const dupAlias = db.prepare('SELECT id FROM profiles WHERE alias = ? COLLATE NOCASE').get(alias)
      if (dupAlias) {
        throw new Error(`Alias “${alias}” sudah digunakan`)
      }

      const id = randomUUID()
      const record: ProfileRecord = {
        id,
        alias,
        avatarColor: input.avatarColor,
        icon: input.icon,
        sortOrder: countRow.cnt,
        lastUrl: input.lastUrl ?? DEFAULT_MUSE_URL,
        zoomFactor: input.zoomFactor ?? 1,
        authState: input.authState ?? 'login_required',
        authCheckedAtUtc: null,
        sessionEpoch: 1,
        lastUsedAtUtc: null,
        createdAtUtc: now,
        updatedAtUtc: now,
        sourceLegacyId: input.sourceLegacyId ?? null
      }

      db.prepare(
        `INSERT INTO profiles (
          id, alias, avatar_color, icon, sort_order, last_url, zoom_factor,
          auth_state, auth_checked_at, session_epoch, last_used_at, created_at, updated_at, source_legacy_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        record.id,
        record.alias,
        record.avatarColor,
        record.icon,
        record.sortOrder,
        record.lastUrl,
        record.zoomFactor,
        record.authState,
        record.authCheckedAtUtc,
        record.sessionEpoch,
        record.lastUsedAtUtc,
        record.createdAtUtc,
        record.updatedAtUtc,
        record.sourceLegacyId
      )
      return record
    })
  }

  updateProfile(
    id: string,
    patch: Partial<Pick<ProfileRecord, 'alias' | 'avatarColor' | 'icon' | 'sortOrder' | 'lastUrl' | 'zoomFactor' | 'lastUsedAtUtc'>>
  ): ProfileRecord {
    return this.tx(() => {
      const db = this.conn()
      const existing = this.getProfile(id)
      if (!existing) throw new Error(`Profil tidak ditemukan: ${id}`)

      let nextAlias = existing.alias
      if (patch.alias !== undefined) {
        nextAlias = patch.alias.trim()
        if (nextAlias.length < 1 || nextAlias.length > 50) throw new Error('Alias wajib 1–50 karakter')
        const dup = db
          .prepare('SELECT id FROM profiles WHERE alias = ? COLLATE NOCASE AND id != ?')
          .get(nextAlias, id)
        if (dup) throw new Error(`Alias “${nextAlias}” sudah digunakan`)
      }

      const updated: ProfileRecord = {
        ...existing,
        alias: nextAlias,
        avatarColor: patch.avatarColor ?? existing.avatarColor,
        icon: patch.icon ?? existing.icon,
        sortOrder: patch.sortOrder ?? existing.sortOrder,
        lastUrl: patch.lastUrl ?? existing.lastUrl,
        zoomFactor: patch.zoomFactor ?? existing.zoomFactor,
        lastUsedAtUtc: patch.lastUsedAtUtc !== undefined ? patch.lastUsedAtUtc : existing.lastUsedAtUtc,
        updatedAtUtc: Date.now()
      }

      db.prepare(
        `UPDATE profiles SET alias=?, avatar_color=?, icon=?, sort_order=?, last_url=?, zoom_factor=?, last_used_at=?, updated_at=? WHERE id=?`
      ).run(
        updated.alias,
        updated.avatarColor,
        updated.icon,
        updated.sortOrder,
        updated.lastUrl,
        updated.zoomFactor,
        updated.lastUsedAtUtc,
        updated.updatedAtUtc,
        id
      )
      return updated
    })
  }

  /**
   * DS-04 & AK-04: Perubahan status login menaikkan sessionEpoch ketika berganti akun/logout
   * sehingga pengamatan kuota sesi lama otomatis keluar dari hitungan aktif.
   */
  setProfileAuthState(id: string, authState: AuthState, opts?: { bumpSessionEpoch?: boolean; nowUtc?: number }): ProfileRecord {
    const now = opts?.nowUtc ?? Date.now()
    return this.tx(() => {
      const existing = this.getProfile(id)
      if (!existing) throw new Error(`Profil tidak ditemukan: ${id}`)
      const bump = opts?.bumpSessionEpoch || (existing.authState === 'authenticated' && authState === 'login_required')
      const nextEpoch = bump ? existing.sessionEpoch + 1 : existing.sessionEpoch
      this.conn()
        .prepare('UPDATE profiles SET auth_state=?, auth_checked_at=?, session_epoch=?, updated_at=? WHERE id=?')
        .run(authState, now, nextEpoch, now, id)
      return this.getProfile(id)!
    })
  }

  /**
   * AK-05 & DT-02: Hapus profil. Jika media dipertahankan, lepaskan relasi profile_id
   * dan simpan `detached_from_alias` agar tidak otomatis tertaut ke profil baru bernama sama.
   */
  deleteProfileTransactional(id: string, opts: { deleteMedia: boolean; deleteHistory: boolean }): void {
    this.tx(() => {
      const db = this.conn()
      const existing = this.getProfile(id)
      if (!existing) throw new Error(`Profil tidak ditemukan: ${id}`)

      if (opts.deleteMedia) {
        db.prepare('DELETE FROM media WHERE profile_id = ?').run(id)
      } else {
        db.prepare('UPDATE media SET profile_id = NULL, detached_from_alias = ? WHERE profile_id = ?').run(
          existing.alias,
          id
        )
      }

      if (opts.deleteHistory) {
        db.prepare('DELETE FROM jobs WHERE profile_id = ?').run(id)
        db.prepare('DELETE FROM activities WHERE profile_id = ?').run(id)
        db.prepare('DELETE FROM monthly_summaries WHERE profile_id = ?').run(id)
      }

      db.prepare('DELETE FROM profiles WHERE id = ?').run(id)
    })
  }

  // -------------------------------------------------------------------------
  // Quota Observations & Transitions (DS-04, KU-01..05)
  // -------------------------------------------------------------------------

  private mapObservation(row: Record<string, unknown>): QuotaObservation {
    return {
      id: String(row.id),
      profileId: String(row.profile_id),
      quotaType: String(row.quota_type) as QuotaType,
      status: String(row.status) as QuotaStatus,
      remainingPct: row.remaining_pct === null ? null : Number(row.remaining_pct),
      usedValue: row.used_value === null ? null : Number(row.used_value),
      capacityValue: row.capacity_value === null ? null : Number(row.capacity_value),
      unit: row.unit === null ? null : String(row.unit),
      periodRule: row.period_rule === null ? null : String(row.period_rule),
      planName: row.plan_name === null ? null : String(row.plan_name),
      officialResetAtUtc: row.official_reset_at_utc === null ? null : Number(row.official_reset_at_utc),
      timeZone: row.time_zone === null ? null : String(row.time_zone),
      observedAtUtc: Number(row.observed_at_utc),
      validUntilUtc: row.valid_until_utc === null ? null : Number(row.valid_until_utc),
      source: String(row.source) as QuotaObservation['source'],
      ruleVersion: Number(row.rule_version),
      quality: String(row.quality) as QuotaObservation['quality'],
      seq: Number(row.seq),
      sessionEpoch: Number(row.session_epoch),
      conflict: Boolean(row.conflict)
    }
  }

  private mapTransition(row: Record<string, unknown>): LimitTransition {
    return {
      id: String(row.id),
      profileId: String(row.profile_id),
      quotaType: String(row.quota_type) as QuotaType,
      fromState: String(row.from_state) as QuotaStatus,
      toState: String(row.to_state) as QuotaStatus,
      serviceTimeUtc: row.service_time_utc === null ? null : Number(row.service_time_utc),
      observedAtUtc: Number(row.observed_at_utc),
      uncertaintyStartUtc: row.uncertainty_start_utc === null ? null : Number(row.uncertainty_start_utc),
      uncertaintyEndUtc: row.uncertainty_end_utc === null ? null : Number(row.uncertainty_end_utc),
      planName: row.plan_name === null ? null : String(row.plan_name),
      periodRule: row.period_rule === null ? null : String(row.period_rule),
      timeZone: row.time_zone === null ? null : String(row.time_zone),
      scheduleGroup: row.schedule_group === null ? null : String(row.schedule_group),
      isSharedSchedule: Boolean(row.is_shared_schedule),
      cycleKey: String(row.cycle_key),
      sampleQuality: String(row.sample_quality) as LimitTransition['sampleQuality']
    }
  }

  listObservations(profileId?: string): QuotaObservation[] {
    const db = this.conn()
    const rows = profileId
      ? (db
          .prepare('SELECT * FROM quota_observations WHERE profile_id = ? ORDER BY observed_at_utc DESC, seq DESC')
          .all(profileId) as Array<Record<string, unknown>>)
      : (db
          .prepare('SELECT * FROM quota_observations ORDER BY observed_at_utc DESC, seq DESC')
          .all() as Array<Record<string, unknown>>)
    return rows.map((r) => this.mapObservation(r))
  }

  listTransitions(profileId?: string): LimitTransition[] {
    const db = this.conn()
    const rows = profileId
      ? (db
          .prepare('SELECT * FROM limit_transitions WHERE profile_id = ? ORDER BY observed_at_utc DESC')
          .all(profileId) as Array<Record<string, unknown>>)
      : (db.prepare('SELECT * FROM limit_transitions ORDER BY observed_at_utc DESC').all() as Array<Record<string, unknown>>)
    return rows.map((r) => this.mapTransition(r))
  }

  /**
   * KU-01 / KU-03 / DS-04: Catat observasi kuota + deteksi otomatis transisi `available <-> limit`.
   * Respons lebih lama (`observedAtUtc` lebih kecil dari observasi terbaru) tidak menimpa data aktif.
   */
  recordQuotaObservationTransactional(
    input: RecordObservationInput,
    opts?: { observedAtUtc?: number; sessionEpoch?: number; serviceTimeUtc?: number | null }
  ): QuotaObservation {
    const now = opts?.observedAtUtc ?? Date.now()
    return this.tx(() => {
      const db = this.conn()
      const profile = this.getProfile(input.profileId)
      if (!profile) throw new Error(`Profil tidak ditemukan: ${input.profileId}`)
      const epoch = opts?.sessionEpoch ?? profile.sessionEpoch

      const prevRow = db
        .prepare(
          `SELECT * FROM quota_observations
           WHERE profile_id = ? AND quota_type = ? AND session_epoch = ?
           ORDER BY observed_at_utc DESC, seq DESC LIMIT 1`
        )
        .get(input.profileId, input.quotaType, epoch) as Record<string, unknown> | undefined
      const prev = prevRow ? this.mapObservation(prevRow) : null

      const seqRow = db
        .prepare('SELECT COALESCE(MAX(seq), 0) AS max_seq FROM quota_observations WHERE profile_id = ? AND quota_type = ?')
        .get(input.profileId, input.quotaType) as { max_seq: number }
      const seq = seqRow.max_seq + 1

      const remainingPct = computeRemainingPct({
        remainingPct: input.remainingPct ?? null,
        usedValue: input.usedValue ?? null,
        capacityValue: input.capacityValue ?? null,
        unit: input.unit ?? null
      })

      const tz = input.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'Asia/Jakarta'
      const obs: QuotaObservation = {
        id: randomUUID(),
        profileId: input.profileId,
        quotaType: input.quotaType,
        status: input.status,
        remainingPct,
        usedValue: input.usedValue ?? null,
        capacityValue: input.capacityValue ?? null,
        unit: input.unit ?? null,
        periodRule: input.periodRule ?? null,
        planName: input.planName ?? null,
        officialResetAtUtc: input.officialResetAtUtc ?? null,
        timeZone: tz,
        observedAtUtc: now,
        validUntilUtc: input.validUntilUtc ?? null,
        source: input.source,
        ruleVersion: 1,
        quality: input.sampleQuality ?? 'valid',
        seq,
        sessionEpoch: epoch,
        conflict: Boolean(input.conflict)
      }

      db.prepare(
        `INSERT INTO quota_observations (
          id, profile_id, quota_type, status, remaining_pct, used_value, capacity_value, unit,
          period_rule, plan_name, official_reset_at_utc, time_zone, observed_at_utc, valid_until_utc,
          source, rule_version, quality, seq, session_epoch, conflict
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        obs.id,
        obs.profileId,
        obs.quotaType,
        obs.status,
        obs.remainingPct,
        obs.usedValue,
        obs.capacityValue,
        obs.unit,
        obs.periodRule,
        obs.planName,
        obs.officialResetAtUtc,
        obs.timeZone,
        obs.observedAtUtc,
        obs.validUntilUtc,
        obs.source,
        obs.ruleVersion,
        obs.quality,
        obs.seq,
        obs.sessionEpoch,
        obs.conflict ? 1 : 0
      )

      // KU-03: Catat transisi satu kali untuk available -> limit atau limit -> available (hanya jika bukan observasi lampau)
      const isNewerThanPrev = !prev || now >= prev.observedAtUtc
      if (
        isNewerThanPrev &&
        prev &&
        prev.status !== obs.status &&
        ((prev.status === 'available' && obs.status === 'limit') || (prev.status === 'limit' && obs.status === 'available'))
      ) {
        const cycleKey = input.isSharedSchedule && input.scheduleGroup
          ? `${input.scheduleGroup}:${new Date(now).toISOString().slice(0, 10)}`
          : `${obs.profileId}:${obs.quotaType}:${new Date(now).toISOString().slice(0, 10)}:${seq}`
        db.prepare(
          `INSERT INTO limit_transitions (
            id, profile_id, quota_type, from_state, to_state, service_time_utc, observed_at_utc,
            uncertainty_start_utc, uncertainty_end_utc, plan_name, period_rule, time_zone,
            schedule_group, is_shared_schedule, cycle_key, sample_quality
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          randomUUID(),
          obs.profileId,
          obs.quotaType,
          prev.status,
          obs.status,
          opts?.serviceTimeUtc ?? null,
          now,
          prev.observedAtUtc,
          now,
          obs.planName,
          obs.periodRule,
          obs.timeZone,
          input.scheduleGroup ?? null,
          input.isSharedSchedule ? 1 : 0,
          cycleKey,
          input.sampleQuality ?? 'valid'
        )
      }

      return obs
    })
  }

  insertTransition(tr: Omit<LimitTransition, 'id'>): LimitTransition {
    const id = randomUUID()
    const full: LimitTransition = { ...tr, id }
    this.conn()
      .prepare(
        `INSERT INTO limit_transitions (
          id, profile_id, quota_type, from_state, to_state, service_time_utc, observed_at_utc,
          uncertainty_start_utc, uncertainty_end_utc, plan_name, period_rule, time_zone,
          schedule_group, is_shared_schedule, cycle_key, sample_quality
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        full.id,
        full.profileId,
        full.quotaType,
        full.fromState,
        full.toState,
        full.serviceTimeUtc,
        full.observedAtUtc,
        full.uncertaintyStartUtc,
        full.uncertaintyEndUtc,
        full.planName,
        full.periodRule,
        full.timeZone,
        full.scheduleGroup,
        full.isSharedSchedule ? 1 : 0,
        full.cycleKey,
        full.sampleQuality
      )
    return full
  }

  // -------------------------------------------------------------------------
  // Video Jobs (VD-02..06)
  // -------------------------------------------------------------------------

  private mapJob(row: Record<string, unknown>): VideoJob {
    return {
      id: String(row.id),
      attemptId: String(row.attempt_id),
      profileId: String(row.profile_id),
      title: String(row.title),
      promptSummary: String(row.prompt_summary),
      status: String(row.status) as JobState,
      downloadState: String(row.download_state) as DownloadState,
      needsPage: Boolean(row.needs_page),
      serverIndependent: Boolean(row.server_independent),
      externalJobRef: row.external_job_ref === null ? null : String(row.external_job_ref),
      resultUrl: row.result_url === null ? null : String(row.result_url),
      mediaId: row.media_id === null ? null : String(row.media_id),
      failureReason: row.failure_reason === null ? null : String(row.failure_reason),
      supersedesJobId: row.supersedes_job_id === null ? null : String(row.supersedes_job_id),
      duplicateWarning: Boolean(row.duplicate_warning),
      createdAtUtc: Number(row.created_at_utc),
      updatedAtUtc: Number(row.updated_at_utc)
    }
  }

  listJobs(): VideoJob[] {
    const rows = this.conn().prepare('SELECT * FROM jobs ORDER BY created_at_utc DESC').all() as Array<Record<string, unknown>>
    return rows.map((r) => this.mapJob(r))
  }

  getActiveTurnJob(): VideoJob | null {
    const row = this.conn()
      .prepare(`SELECT * FROM jobs WHERE status IN ${ACTIVE_JOB_STATES_SQL} ORDER BY created_at_utc DESC LIMIT 1`)
      .get() as Record<string, unknown> | undefined
    return row ? this.mapJob(row) : null
  }

  /**
   * VD-02 & VD-03: Transaksi tunggal mengunci giliran video aktif di seluruh aplikasi.
   * Menolak klik ganda (`attemptId` unik) dan menolak pekerjaan kedua selama giliran terpakai.
   */
  startManagedJobTransactional(
    input: StartJobInput,
    opts?: { supersedesJobId?: string | null; nowUtc?: number }
  ): { ok: boolean; job?: VideoJob; blockedBy?: VideoJob; reason?: string } {
    const now = opts?.nowUtc ?? Date.now()
    return this.tx(() => {
      const db = this.conn()
      const profile = this.getProfile(input.profileId)
      if (!profile) return { ok: false, reason: 'Profil tidak ditemukan' }

      const dupAttempt = db
        .prepare('SELECT * FROM jobs WHERE attempt_id = ?')
        .get(input.attemptId) as Record<string, unknown> | undefined
      if (dupAttempt) {
        return { ok: false, blockedBy: this.mapJob(dupAttempt), reason: 'Percobaan ini sudah dicatat (cegah klik ganda)' }
      }

      const active = this.getActiveTurnJob()
      if (active) {
        const owner = this.getProfile(active.profileId)
        return {
          ok: false,
          blockedBy: active,
          reason: `Giliran video sedang dipakai oleh “${owner?.alias ?? 'profil lain'}” (${active.status}).`
        }
      }

      const job: VideoJob = {
        id: randomUUID(),
        attemptId: input.attemptId,
        profileId: input.profileId,
        title: input.title.trim(),
        promptSummary: input.promptSummary.trim().slice(0, 500),
        status: 'sending',
        downloadState: 'not_local',
        needsPage: input.needsPage,
        serverIndependent: input.serverIndependent,
        externalJobRef: null,
        resultUrl: null,
        mediaId: null,
        failureReason: null,
        supersedesJobId: opts?.supersedesJobId ?? null,
        duplicateWarning: Boolean(opts?.supersedesJobId),
        createdAtUtc: now,
        updatedAtUtc: now
      }

      db.prepare(
        `INSERT INTO jobs (
          id, attempt_id, profile_id, title, prompt_summary, status, download_state,
          needs_page, server_independent, external_job_ref, result_url, media_id,
          failure_reason, supersedes_job_id, duplicate_warning, created_at_utc, updated_at_utc
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        job.id,
        job.attemptId,
        job.profileId,
        job.title,
        job.promptSummary,
        job.status,
        job.downloadState,
        job.needsPage ? 1 : 0,
        job.serverIndependent ? 1 : 0,
        job.externalJobRef,
        job.resultUrl,
        job.mediaId,
        job.failureReason,
        job.supersedesJobId,
        job.duplicateWarning ? 1 : 0,
        job.createdAtUtc,
        job.updatedAtUtc
      )

      return { ok: true, job }
    })
  }

  updateJobStatus(
    jobId: string,
    patch: {
      status: JobState
      externalJobRef?: string | null
      resultUrl?: string | null
      failureReason?: string | null
      serverIndependent?: boolean
      needsPage?: boolean
      duplicateWarning?: boolean
    }
  ): VideoJob {
    return this.tx(() => {
      const db = this.conn()
      const row = db.prepare('SELECT * FROM jobs WHERE id = ?').get(jobId) as Record<string, unknown> | undefined
      if (!row) throw new Error(`Pekerjaan tidak ditemukan: ${jobId}`)
      const cur = this.mapJob(row)
      const now = Date.now()
      const next: VideoJob = {
        ...cur,
        status: patch.status,
        externalJobRef: patch.externalJobRef !== undefined ? patch.externalJobRef : cur.externalJobRef,
        resultUrl: patch.resultUrl !== undefined ? patch.resultUrl : cur.resultUrl,
        failureReason: patch.failureReason !== undefined ? patch.failureReason : cur.failureReason,
        serverIndependent: patch.serverIndependent !== undefined ? patch.serverIndependent : cur.serverIndependent,
        needsPage: patch.needsPage !== undefined ? patch.needsPage : cur.needsPage,
        duplicateWarning: patch.duplicateWarning !== undefined ? patch.duplicateWarning : cur.duplicateWarning,
        updatedAtUtc: now
      }
      db.prepare(
        `UPDATE jobs SET status=?, external_job_ref=?, result_url=?, failure_reason=?, server_independent=?, needs_page=?, duplicate_warning=?, updated_at_utc=? WHERE id=?`
      ).run(
        next.status,
        next.externalJobRef,
        next.resultUrl,
        next.failureReason,
        next.serverIndependent ? 1 : 0,
        next.needsPage ? 1 : 0,
        next.duplicateWarning ? 1 : 0,
        next.updatedAtUtc,
        jobId
      )
      return next
    })
  }

  /** VD-04: Tutup pencatatan lokal yang ambigu untuk melepas giliran tanpa menyatakan tugas server batal. */
  closeAmbiguousJobLocally(jobId: string): VideoJob {
    return this.updateJobStatus(jobId, {
      status: 'closed_locally',
      failureReason: 'Ditutup pengguna — hasil di server belum diketahui'
    })
  }

  markJobDownloadState(jobId: string, downloadState: DownloadState, mediaId?: string | null): VideoJob {
    return this.tx(() => {
      const db = this.conn()
      const row = db.prepare('SELECT * FROM jobs WHERE id = ?').get(jobId) as Record<string, unknown> | undefined
      if (!row) throw new Error(`Pekerjaan tidak ditemukan: ${jobId}`)
      const now = Date.now()
      db.prepare('UPDATE jobs SET download_state=?, media_id=COALESCE(?, media_id), updated_at_utc=? WHERE id=?').run(
        downloadState,
        mediaId ?? null,
        now,
        jobId
      )
      const updated = db.prepare('SELECT * FROM jobs WHERE id = ?').get(jobId) as Record<string, unknown>
      return this.mapJob(updated)
    })
  }

  /** RC-02: Saat startup, ubah `sending` yang terputus menjadi `uncertain` (jangan pernah tandai gagal atau kirim ulang). */
  recoverPendingSendingJobsOnStartup(): number {
    return this.tx(() => {
      const res = this.conn()
        .prepare(
          `UPDATE jobs SET status='uncertain', failure_reason='Aplikasi terhenti saat mengirim — perlu diperiksa', updated_at_utc=? WHERE status='sending'`
        )
        .run(Date.now())
      return Number(res.changes)
    })
  }

  // -------------------------------------------------------------------------
  // Drafts (CT-02 / PV-01)
  // -------------------------------------------------------------------------

  listDrafts(): AppDraft[] {
    const rows = this.conn().prepare('SELECT * FROM drafts ORDER BY updated_at_utc DESC').all() as Array<Record<string, unknown>>
    return rows.map((r) => {
      let content = ''
      try {
        content = unprotectLocalString(String(r.encrypted_content), this.dpapi)
      } catch {
        content = '[Draf terlindungi DPAPI tidak dapat dibuka di akun Windows ini]'
      }
      return {
        id: String(r.id),
        profileId: String(r.profile_id),
        title: String(r.title),
        content,
        attachmentMediaIds: JSON.parse(String(r.attachment_media_ids || '[]')) as string[],
        sourceContextInfo: r.source_context_info === null ? null : String(r.source_context_info),
        version: Number(r.version),
        updatedAtUtc: Number(r.updated_at_utc)
      }
    })
  }

  saveDraft(input: SaveDraftInput): AppDraft {
    const now = Date.now()
    const encrypted = protectLocalString(input.content, this.dpapi)
    return this.tx(() => {
      const db = this.conn()
      const existing = input.id
        ? (db.prepare('SELECT version FROM drafts WHERE id = ?').get(input.id) as { version?: number } | undefined)
        : undefined
      const id = input.id ?? randomUUID()
      const version = existing?.version ? existing.version + 1 : 1
      db.prepare(
        `INSERT INTO drafts (id, profile_id, title, encrypted_content, attachment_media_ids, source_context_info, version, updated_at_utc)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           title=excluded.title, encrypted_content=excluded.encrypted_content,
           attachment_media_ids=excluded.attachment_media_ids, source_context_info=excluded.source_context_info,
           version=excluded.version, updated_at_utc=excluded.updated_at_utc`
      ).run(
        id,
        input.profileId,
        input.title,
        encrypted,
        JSON.stringify(input.attachmentMediaIds),
        input.sourceContextInfo ?? null,
        version,
        now
      )
      return {
        id,
        profileId: input.profileId,
        title: input.title,
        content: input.content,
        attachmentMediaIds: input.attachmentMediaIds,
        sourceContextInfo: input.sourceContextInfo ?? null,
        version,
        updatedAtUtc: now
      }
    })
  }

  deleteDraft(id: string): void {
    this.conn().prepare('DELETE FROM drafts WHERE id = ?').run(id)
  }

  // -------------------------------------------------------------------------
  // Media (MD-01..03)
  // -------------------------------------------------------------------------

  private mapMedia(row: Record<string, unknown>): MediaItem {
    return {
      id: String(row.id),
      profileId: row.profile_id === null ? null : String(row.profile_id),
      detachedFromAlias: row.detached_from_alias === null ? null : String(row.detached_from_alias),
      jobId: row.job_id === null ? null : String(row.job_id),
      relativePath: String(row.relative_path),
      originalName: String(row.original_name),
      mimeType: row.mime_type === null ? null : String(row.mime_type),
      sizeBytes: Number(row.size_bytes),
      sha256: String(row.sha256),
      downloadState: String(row.download_state) as DownloadState,
      createdAtUtc: Number(row.created_at_utc)
    }
  }

  listMedia(): MediaItem[] {
    const drafts = this.conn().prepare('SELECT attachment_media_ids FROM drafts').all() as Array<{ attachment_media_ids: string }>
    const refCounts = new Map<string, number>()
    for (const d of drafts) {
      const ids = JSON.parse(d.attachment_media_ids || '[]') as string[]
      for (const mid of ids) refCounts.set(mid, (refCounts.get(mid) ?? 0) + 1)
    }
    const rows = this.conn().prepare('SELECT * FROM media ORDER BY created_at_utc DESC').all() as Array<Record<string, unknown>>
    return rows.map((r) => {
      const item = this.mapMedia(r)
      return { ...item, refCount: refCounts.get(item.id) ?? 0 }
    })
  }

  findMediaByHashInProfile(profileId: string | null, sha256: string): MediaItem | null {
    const row = profileId
      ? (this.conn()
          .prepare('SELECT * FROM media WHERE profile_id = ? AND sha256 = ? LIMIT 1')
          .get(profileId, sha256) as Record<string, unknown> | undefined)
      : (this.conn()
          .prepare('SELECT * FROM media WHERE profile_id IS NULL AND sha256 = ? LIMIT 1')
          .get(sha256) as Record<string, unknown> | undefined)
    return row ? this.mapMedia(row) : null
  }

  insertMedia(item: Omit<MediaItem, 'existsOnDisk' | 'refCount'>): MediaItem {
    this.conn()
      .prepare(
        `INSERT INTO media (id, profile_id, detached_from_alias, job_id, relative_path, original_name, mime_type, size_bytes, sha256, download_state, created_at_utc)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        item.id,
        item.profileId,
        item.detachedFromAlias,
        item.jobId,
        item.relativePath,
        item.originalName,
        item.mimeType,
        item.sizeBytes,
        item.sha256,
        item.downloadState,
        item.createdAtUtc
      )
    return item
  }

  updateMediaPath(mediaId: string, relativePath: string, sizeBytes?: number): void {
    if (sizeBytes !== undefined) {
      this.conn().prepare('UPDATE media SET relative_path=?, size_bytes=?, download_state=? WHERE id=?').run(
        relativePath,
        sizeBytes,
        'saved_local',
        mediaId
      )
    } else {
      this.conn().prepare('UPDATE media SET relative_path=?, download_state=? WHERE id=?').run(
        relativePath,
        'saved_local',
        mediaId
      )
    }
  }

  deleteMediaRecord(mediaId: string): MediaItem | null {
    const row = this.conn().prepare('SELECT * FROM media WHERE id = ?').get(mediaId) as Record<string, unknown> | undefined
    if (!row) return null
    this.conn().prepare('DELETE FROM media WHERE id = ?').run(mediaId)
    return this.mapMedia(row)
  }

  // -------------------------------------------------------------------------
  // Activities & Notification Dedup (NT-01, NT-02)
  // -------------------------------------------------------------------------

  listActivities(): ActivityEvent[] {
    const rows = this.conn()
      .prepare('SELECT * FROM activities ORDER BY is_open DESC, created_at_utc DESC LIMIT 300')
      .all() as Array<Record<string, unknown>>
    return rows.map((r) => ({
      id: String(r.id),
      profileId: r.profile_id === null ? null : String(r.profile_id),
      eventType: String(r.event_type) as ActivityEvent['eventType'],
      dedupKey: String(r.dedup_key),
      title: String(r.title),
      detail: String(r.detail),
      actionLabel: r.action_label === null ? null : String(r.action_label),
      actionTarget: r.action_target_json ? (JSON.parse(String(r.action_target_json)) as ActivityEvent['actionTarget']) : null,
      isOpen: Boolean(r.is_open),
      createdAtUtc: Number(r.created_at_utc)
    }))
  }

  hasNotifSent(dedupKey: string, channel: 'in_app' | 'windows'): boolean {
    const row = this.conn()
      .prepare('SELECT 1 FROM notif_dedup WHERE dedup_key = ? AND channel = ?')
      .get(dedupKey, channel)
    return Boolean(row)
  }

  markNotifSent(dedupKey: string, channel: 'in_app' | 'windows', nowUtc = Date.now()): void {
    this.conn()
      .prepare('INSERT OR IGNORE INTO notif_dedup (dedup_key, channel, sent_at_utc) VALUES (?, ?, ?)')
      .run(dedupKey, channel, nowUtc)
  }

  addActivity(ev: Omit<ActivityEvent, 'id' | 'createdAtUtc'>, nowUtc = Date.now()): ActivityEvent {
    const id = randomUUID()
    const full: ActivityEvent = { ...ev, id, createdAtUtc: nowUtc }
    this.conn()
      .prepare(
        `INSERT INTO activities (id, profile_id, event_type, dedup_key, title, detail, action_label, action_target_json, is_open, created_at_utc)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        full.id,
        full.profileId,
        full.eventType,
        full.dedupKey,
        full.title,
        full.detail,
        full.actionLabel,
        full.actionTarget ? JSON.stringify(full.actionTarget) : null,
        full.isOpen ? 1 : 0,
        full.createdAtUtc
      )
    return full
  }

  resolveActivity(id: string): void {
    this.conn().prepare('UPDATE activities SET is_open = 0 WHERE id = ?').run(id)
  }

  resolveActivitiesByType(eventType: ActivityEvent['eventType'], profileId?: string | null): void {
    if (profileId === undefined) {
      this.conn().prepare('UPDATE activities SET is_open = 0 WHERE event_type = ? AND is_open = 1').run(eventType)
    } else if (profileId === null) {
      this.conn()
        .prepare('UPDATE activities SET is_open = 0 WHERE event_type = ? AND profile_id IS NULL AND is_open = 1')
        .run(eventType)
    } else {
      this.conn()
        .prepare('UPDATE activities SET is_open = 0 WHERE event_type = ? AND profile_id = ? AND is_open = 1')
        .run(eventType, profileId)
    }
  }

  clearClosedActivities(): void {
    this.conn().prepare('DELETE FROM activities WHERE is_open = 0').run()
  }

  // -------------------------------------------------------------------------
  // Backups Metadata (BK-01..03)
  // -------------------------------------------------------------------------

  listBackups(): BackupRecord[] {
    const rows = this.conn().prepare('SELECT * FROM backups ORDER BY created_at_utc DESC').all() as Array<Record<string, unknown>>
    return rows.map((r) => ({
      id: String(r.id),
      filePath: String(r.file_path),
      kind: String(r.kind) as BackupRecord['kind'],
      schemaVersion: Number(r.schema_version),
      sha256: String(r.sha256),
      scopeJson: String(r.scope_json),
      encrypted: Boolean(r.encrypted),
      verified: Boolean(r.verified),
      pinnedForUpdate: Boolean(r.pinned_for_update),
      createdAtUtc: Number(r.created_at_utc)
    }))
  }

  insertBackup(rec: BackupRecord): void {
    this.conn()
      .prepare(
        `INSERT INTO backups (id, file_path, kind, schema_version, sha256, scope_json, encrypted, verified, pinned_for_update, created_at_utc)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        rec.id,
        rec.filePath,
        rec.kind,
        rec.schemaVersion,
        rec.sha256,
        rec.scopeJson,
        rec.encrypted ? 1 : 0,
        rec.verified ? 1 : 0,
        rec.pinnedForUpdate ? 1 : 0,
        rec.createdAtUtc
      )
  }

  deleteBackupRecord(id: string): void {
    this.conn().prepare('DELETE FROM backups WHERE id = ?').run(id)
  }

  // -------------------------------------------------------------------------
  // Retention & Idempotent Monthly Rollup (DT-01, DT-02)
  // -------------------------------------------------------------------------

  runRetentionAndRollup(nowUtc = Date.now()): { prunedObservations: number; prunedActivities: number; prunedJobs: number } {
    const cutoff = nowUtc - RETENTION_DETAILS_DAYS * DAY_MS
    return this.tx(() => {
      const db = this.conn()

      // Idempotent monthly rollup (replace from full current observations + transitions >= month_key)
      const oldObs = db
        .prepare('SELECT profile_id, quota_type, remaining_pct, observed_at_utc FROM quota_observations WHERE observed_at_utc < ? ORDER BY observed_at_utc ASC')
        .all(cutoff) as Array<{ profile_id: string; quota_type: string; remaining_pct: number | null; observed_at_utc: number }>

      const monthMap = new Map<string, { monthKey: string; profileId: string; quotaType: string; obsCount: number; lastPct: number | null; limitCount: number; recoveryCount: number }>()
      for (const o of oldObs) {
        const monthKey = new Date(o.observed_at_utc).toISOString().slice(0, 7)
        const k = `${monthKey}|${o.profile_id}|${o.quota_type}`
        const e = monthMap.get(k) ?? { monthKey, profileId: o.profile_id, quotaType: o.quota_type, obsCount: 0, lastPct: null, limitCount: 0, recoveryCount: 0 }
        e.obsCount++
        if (o.remaining_pct !== null) e.lastPct = o.remaining_pct
        monthMap.set(k, e)
      }

      const oldTr = db
        .prepare('SELECT profile_id, quota_type, to_state, observed_at_utc FROM limit_transitions WHERE observed_at_utc < ?')
        .all(cutoff) as Array<{ profile_id: string; quota_type: string; to_state: string; observed_at_utc: number }>
      for (const t of oldTr) {
        const monthKey = new Date(t.observed_at_utc).toISOString().slice(0, 7)
        const k = `${monthKey}|${t.profile_id}|${t.quota_type}`
        const e = monthMap.get(k) ?? { monthKey, profileId: t.profile_id, quotaType: t.quota_type, obsCount: 0, lastPct: null, limitCount: 0, recoveryCount: 0 }
        if (t.to_state === 'limit') e.limitCount++
        if (t.to_state === 'available') e.recoveryCount++
        monthMap.set(k, e)
      }

      for (const e of monthMap.values()) {
        db.prepare(
          `INSERT INTO monthly_summaries (month_key, profile_id, quota_type, limit_count, recovery_count, obs_count, last_remaining_pct)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(month_key, profile_id, quota_type) DO UPDATE SET
             limit_count = MAX(monthly_summaries.limit_count, excluded.limit_count),
             recovery_count = MAX(monthly_summaries.recovery_count, excluded.recovery_count),
             obs_count = MAX(monthly_summaries.obs_count, excluded.obs_count),
             last_remaining_pct = COALESCE(excluded.last_remaining_pct, monthly_summaries.last_remaining_pct)`
        ).run(e.monthKey, e.profileId, e.quotaType, e.limitCount, e.recoveryCount, e.obsCount, e.lastPct)
      }

      // Pertahankan observasi terbaru per (profile_id, quota_type) agar status terakhir tidak pernah hilang
      const prunedObsRes = db
        .prepare(
          `DELETE FROM quota_observations
           WHERE observed_at_utc < ?
             AND id NOT IN (
               SELECT id FROM (
                 SELECT id, ROW_NUMBER() OVER (PARTITION BY profile_id, quota_type ORDER BY observed_at_utc DESC, seq DESC) AS rn
                 FROM quota_observations
               ) WHERE rn = 1
             )`
        )
        .run(cutoff)

      // Detail aktivitas tertutup > 90 hari
      const prunedActRes = db
        .prepare('DELETE FROM activities WHERE is_open = 0 AND created_at_utc < ?')
        .run(cutoff)

      // Kosongkan detail teknis prompt_summary pada pekerjaan selesai > 90 hari, tetap pertahankan indeks hasil
      const prunedJobRes = db
        .prepare(
          `UPDATE jobs SET prompt_summary = ''
           WHERE status IN ('completed', 'rejected_or_failed', 'closed_locally')
             AND updated_at_utc < ?
             AND prompt_summary != ''`
        )
        .run(cutoff)

      return {
        prunedObservations: Number(prunedObsRes.changes),
        prunedActivities: Number(prunedActRes.changes),
        prunedJobs: Number(prunedJobRes.changes)
      }
    })
  }

  getMonthlySummaries(): Array<{
    monthKey: string
    profileId: string
    quotaType: string
    limitCount: number
    recoveryCount: number
    obsCount: number
    lastRemainingPct: number | null
  }> {
    const rows = this.conn()
      .prepare('SELECT * FROM monthly_summaries ORDER BY month_key DESC')
      .all() as Array<Record<string, unknown>>
    return rows.map((r) => ({
      monthKey: String(r.month_key),
      profileId: String(r.profile_id),
      quotaType: String(r.quota_type),
      limitCount: Number(r.limit_count),
      recoveryCount: Number(r.recovery_count),
      obsCount: Number(r.obs_count),
      lastRemainingPct: r.last_remaining_pct === null ? null : Number(r.last_remaining_pct)
    }))
  }

  // -------------------------------------------------------------------------
  // Export / Import Raw Snapshot for BackupManager (excludes sessions & creds!)
  // -------------------------------------------------------------------------

  exportBackupPayload(): Record<string, unknown> {
    const db = this.conn()
    return {
      schemaVersion: SCHEMA_VERSION,
      exportedAtUtc: Date.now(),
      settings: this.getSettings(),
      profiles: db.prepare('SELECT * FROM profiles').all(),
      quota_observations: db.prepare('SELECT * FROM quota_observations').all(),
      limit_transitions: db.prepare('SELECT * FROM limit_transitions').all(),
      monthly_summaries: db.prepare('SELECT * FROM monthly_summaries').all(),
      jobs: db.prepare('SELECT * FROM jobs').all(),
      drafts: db.prepare('SELECT * FROM drafts').all(),
      media: db.prepare('SELECT * FROM media').all()
    }
  }

  applyBackupPayload(
    payload: Record<string, unknown>,
    opts: { profiles?: boolean; stats?: boolean; drafts?: boolean; settings?: boolean }
  ): void {
    this.tx(() => {
      const db = this.conn()
      if (opts.settings !== false && payload.settings) {
        const parsed = settingsSchema.parse(payload.settings)
        db.prepare('UPDATE settings SET json = ? WHERE id = 1').run(JSON.stringify(parsed))
      }
      if (opts.profiles !== false && Array.isArray(payload.profiles)) {
        for (const raw of payload.profiles as Array<Record<string, unknown>>) {
          db.prepare(
            `INSERT INTO profiles (
              id, alias, avatar_color, icon, sort_order, last_url, zoom_factor,
              auth_state, auth_checked_at, session_epoch, last_used_at, created_at, updated_at, source_legacy_id
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 'login_required', NULL, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
              alias=excluded.alias, avatar_color=excluded.avatar_color, icon=excluded.icon,
              sort_order=excluded.sort_order, last_url=excluded.last_url, zoom_factor=excluded.zoom_factor,
              updated_at=excluded.updated_at`
          ).run(
            String(raw.id),
            String(raw.alias),
            String(raw.avatar_color),
            String(raw.icon ?? 'initials'),
            Number(raw.sort_order ?? 0),
            String(raw.last_url ?? DEFAULT_MUSE_URL),
            Number(raw.zoom_factor ?? 1),
            Number(raw.session_epoch ?? 1),
            raw.last_used_at === null || raw.last_used_at === undefined ? null : Number(raw.last_used_at),
            Number(raw.created_at ?? Date.now()),
            Number(raw.updated_at ?? Date.now()),
            raw.source_legacy_id === null || raw.source_legacy_id === undefined ? null : String(raw.source_legacy_id)
          )
        }
      }
      if (opts.stats !== false) {
        if (Array.isArray(payload.quota_observations)) {
          for (const raw of payload.quota_observations as Array<Record<string, unknown>>) {
            const exists = db.prepare('SELECT 1 FROM profiles WHERE id = ?').get(String(raw.profile_id))
            if (!exists) continue
            db.prepare(
              `INSERT OR IGNORE INTO quota_observations (
                id, profile_id, quota_type, status, remaining_pct, used_value, capacity_value, unit,
                period_rule, plan_name, official_reset_at_utc, time_zone, observed_at_utc, valid_until_utc,
                source, rule_version, quality, seq, session_epoch, conflict
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
            ).run(
              String(raw.id),
              String(raw.profile_id),
              String(raw.quota_type),
              String(raw.status),
              raw.remaining_pct as number | null,
              raw.used_value as number | null,
              raw.capacity_value as number | null,
              raw.unit as string | null,
              raw.period_rule as string | null,
              raw.plan_name as string | null,
              raw.official_reset_at_utc as number | null,
              raw.time_zone as string | null,
              Number(raw.observed_at_utc),
              raw.valid_until_utc as number | null,
              String(raw.source),
              Number(raw.rule_version ?? 1),
              String(raw.quality ?? 'valid'),
              Number(raw.seq ?? 1),
              Number(raw.session_epoch ?? 1),
              raw.conflict ? 1 : 0
            )
          }
        }
        if (Array.isArray(payload.limit_transitions)) {
          for (const raw of payload.limit_transitions as Array<Record<string, unknown>>) {
            const exists = db.prepare('SELECT 1 FROM profiles WHERE id = ?').get(String(raw.profile_id))
            if (!exists) continue
            db.prepare(
              `INSERT OR IGNORE INTO limit_transitions (
                id, profile_id, quota_type, from_state, to_state, service_time_utc, observed_at_utc,
                uncertainty_start_utc, uncertainty_end_utc, plan_name, period_rule, time_zone,
                schedule_group, is_shared_schedule, cycle_key, sample_quality
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
            ).run(
              String(raw.id),
              String(raw.profile_id),
              String(raw.quota_type),
              String(raw.from_state),
              String(raw.to_state),
              raw.service_time_utc as number | null,
              Number(raw.observed_at_utc),
              raw.uncertainty_start_utc as number | null,
              raw.uncertainty_end_utc as number | null,
              raw.plan_name as string | null,
              raw.period_rule as string | null,
              raw.time_zone as string | null,
              raw.schedule_group as string | null,
              raw.is_shared_schedule ? 1 : 0,
              String(raw.cycle_key),
              String(raw.sample_quality ?? 'valid')
            )
          }
        }
      }
      if (opts.drafts !== false && Array.isArray(payload.drafts)) {
        for (const raw of payload.drafts as Array<Record<string, unknown>>) {
          const exists = db.prepare('SELECT 1 FROM profiles WHERE id = ?').get(String(raw.profile_id))
          if (!exists) continue
          db.prepare(
            `INSERT OR IGNORE INTO drafts (id, profile_id, title, encrypted_content, attachment_media_ids, source_context_info, version, updated_at_utc)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(
            String(raw.id),
            String(raw.profile_id),
            String(raw.title),
            String(raw.encrypted_content),
            String(raw.attachment_media_ids ?? '[]'),
            raw.source_context_info as string | null,
            Number(raw.version ?? 1),
            Number(raw.updated_at_utc ?? Date.now())
          )
        }
      }
    })
  }
}
