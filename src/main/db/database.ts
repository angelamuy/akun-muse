import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import {
  DEFAULT_MUSE_URL,
  MAX_PROFILES,
  SCHEMA_VERSION,
  clampZoom,
  type AspectRatio,
  type ProfileIconName,
  type ShotDuration
} from '../../shared/constants'
import {
  STARTER_TEMPLATES,
  createDefaultShotSpec,
  type ShotSpec
} from '../../shared/cinema-catalog'
import { compileMusePrompt } from '../../shared/cinema-compiler'
import { createDefaultSettings, storedSettingsSchema } from '../../shared/schemas'
import type {
  AppSettings,
  AssetKind,
  AuthState,
  BackupRecord,
  DownloadState,
  MediaItem,
  MediaKind,
  ProfileRecord,
  ResolvedRefInput,
  ShotStatus,
  StudioProject,
  StudioShot
} from '../../shared/types'

export interface WindowStateRow {
  x: number | null
  y: number | null
  width: number
  height: number
  isMaximized: boolean
}

export type WindowStateRecord = WindowStateRow

export interface OpenDbResult {
  corrupted: boolean
  reason: string | null
}

/**
 * Database lokal Akun Muse v3.0 (SQLite WAL bawaan Node 24 / Electron 45).
 * Mendukung migrasi non-destruktif dari `SCHEMA_VERSION = 1` ke `SCHEMA_VERSION = 2`
 * tanpa menghapus profil maupun sesi login yang sudah ada (`Muse 1`, `Muse 2`, dll.).
 */
export class AppDatabase {
  readonly dbPath: string
  private db: DatabaseSync | null = null
  private corrupted = false
  private corruptReason: string | null = null

  constructor(dbPath: string) {
    this.dbPath = dbPath
  }

  open(): OpenDbResult {
    mkdirSync(path.dirname(this.dbPath), { recursive: true })
    const fileExisted = existsSync(this.dbPath)

    if (fileExisted) {
      try {
        const probe = new DatabaseSync(this.dbPath, { readOnly: true })
        const check = probe.prepare('PRAGMA quick_check').get() as { quick_check?: string } | undefined
        probe.close()
        if (!check || check.quick_check !== 'ok') {
          this.corrupted = true
          this.corruptReason = `PRAGMA quick_check: ${check?.quick_check ?? 'unknown'}`
          return { corrupted: true, reason: this.corruptReason }
        }
      } catch (err) {
        this.corrupted = true
        this.corruptReason = err instanceof Error ? err.message : 'File database rusak'
        return { corrupted: true, reason: this.corruptReason }
      }
    }

    this.db = new DatabaseSync(this.dbPath)
    this.db.exec('PRAGMA journal_mode = WAL;')
    this.db.exec('PRAGMA foreign_keys = ON;')
    this.db.exec('PRAGMA synchronous = NORMAL;')
    this.migrate()
    this.ensureStarterProject()
    return { corrupted: false, reason: null }
  }

  isCorrupted(): boolean {
    return this.corrupted
  }

  getCorruptReason(): string | null {
    return this.corruptReason
  }

  close(): void {
    if (!this.db) return
    try {
      this.db.exec('PRAGMA wal_checkpoint(TRUNCATE);')
    } catch {
      // ignore
    }
    this.db.close()
    this.db = null
  }

  private conn(): DatabaseSync {
    if (!this.db) throw new Error('Database belum dibuka')
    return this.db
  }

  private hasColumn(table: string, column: string): boolean {
    const rows = this.conn().prepare(`PRAGMA table_info(${table})`).all() as Array<{ name?: string }>
    return rows.some((r) => r.name === column)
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
        cooldown_until INTEGER,
        cooldown_note TEXT,
        last_used_at INTEGER,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        source_legacy_id TEXT UNIQUE
      );

      CREATE TABLE IF NOT EXISTS media (
        id TEXT PRIMARY KEY,
        profile_id TEXT,
        shot_id TEXT,
        asset_kind TEXT NOT NULL DEFAULT 'output',
        media_kind TEXT NOT NULL DEFAULT 'video',
        detached_from_alias TEXT,
        relative_path TEXT NOT NULL,
        original_name TEXT NOT NULL,
        mime_type TEXT,
        size_bytes INTEGER NOT NULL,
        sha256 TEXT NOT NULL,
        download_state TEXT NOT NULL,
        created_at_utc INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS studio_projects (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        default_aspect_ratio TEXT NOT NULL DEFAULT '16:9',
        default_duration_sec INTEGER NOT NULL DEFAULT 10,
        created_at_utc INTEGER NOT NULL,
        updated_at_utc INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS studio_shots (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES studio_projects(id) ON DELETE CASCADE,
        order_index INTEGER NOT NULL DEFAULT 0,
        title TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'draft',
        spec_json TEXT NOT NULL,
        compiled_prompt TEXT NOT NULL,
        custom_prompt_override TEXT,
        assigned_profile_id TEXT,
        output_media_id TEXT,
        created_at_utc INTEGER NOT NULL,
        updated_at_utc INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_shots_project_order
        ON studio_shots(project_id, order_index ASC);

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

    // Migrasi non-destruktif dari SCHEMA_VERSION = 1 -> 2
    if (!this.hasColumn('profiles', 'cooldown_until')) {
      db.exec('ALTER TABLE profiles ADD COLUMN cooldown_until INTEGER;')
    }
    if (!this.hasColumn('profiles', 'cooldown_note')) {
      db.exec('ALTER TABLE profiles ADD COLUMN cooldown_note TEXT;')
    }
    if (!this.hasColumn('media', 'shot_id')) {
      db.exec('ALTER TABLE media ADD COLUMN shot_id TEXT;')
    }
    if (!this.hasColumn('media', 'asset_kind')) {
      db.exec("ALTER TABLE media ADD COLUMN asset_kind TEXT NOT NULL DEFAULT 'output';")
    }
    if (!this.hasColumn('media', 'media_kind')) {
      db.exec("ALTER TABLE media ADD COLUMN media_kind TEXT NOT NULL DEFAULT 'video';")
    }

    this.setMeta('schema_version', String(SCHEMA_VERSION))

    const existingSettings = db.prepare('SELECT json FROM settings WHERE id = 1').get()
    if (!existingSettings) {
      db.prepare('INSERT INTO settings (id, json) VALUES (1, ?)').run(JSON.stringify(createDefaultSettings()))
    }
  }

  private ensureStarterProject(): void {
    const countRow = this.conn().prepare('SELECT COUNT(*) AS c FROM studio_projects').get() as { c: number }
    if (countRow.c > 0) return

    const project = this.createProject({
      name: 'Kampanye Sinematik Muse',
      description: 'Proyek pembuka untuk mencoba kontrol kamera, lensa, dan alur Shot → Muse.',
      defaultAspectRatio: '16:9',
      defaultDurationSec: 10
    })

    const tpl1 = STARTER_TEMPLATES[0]
    const tpl2 = STARTER_TEMPLATES[1]
    this.createShot({
      projectId: project.id,
      title: 'Shot 01 · Hero Produk Makro',
      spec: tpl1.spec
    })
    this.createShot({
      projectId: project.id,
      title: 'Shot 02 · Establishing Sci-Fi 21:9',
      spec: tpl2.spec
    })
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
      const parsed = JSON.parse(row.json) as Partial<AppSettings>
      return storedSettingsSchema.parse({ ...createDefaultSettings(), ...parsed })
    } catch {
      return createDefaultSettings()
    }
  }

  updateSettings(patch: Partial<AppSettings>): AppSettings {
    const merged = storedSettingsSchema.parse({ ...this.getSettings(), ...patch })
    this.conn()
      .prepare('INSERT INTO settings (id, json) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET json = excluded.json')
      .run(JSON.stringify(merged))
    return merged
  }

  getWindowState(): WindowStateRow | null {
    const row = this.conn().prepare('SELECT * FROM window_state WHERE id = 1').get() as
      | Record<string, unknown>
      | undefined
    if (!row) return null
    return {
      x: row.x === null ? null : Number(row.x),
      y: row.y === null ? null : Number(row.y),
      width: Number(row.width),
      height: Number(row.height),
      isMaximized: Boolean(row.is_maximized)
    }
  }

  setWindowState(state: WindowStateRow): void {
    this.conn()
      .prepare(
        `INSERT INTO window_state (id, x, y, width, height, is_maximized)
         VALUES (1, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET x=excluded.x, y=excluded.y, width=excluded.width, height=excluded.height, is_maximized=excluded.is_maximized`
      )
      .run(state.x, state.y, state.width, state.height, state.isMaximized ? 1 : 0)
  }

  // -------------------------------------------------------------------------
  // Profiles
  // -------------------------------------------------------------------------

  private mapProfile(row: Record<string, unknown>): ProfileRecord {
    return {
      id: String(row.id),
      alias: String(row.alias),
      avatarColor: String(row.avatar_color),
      icon: String(row.icon) as ProfileIconName,
      sortOrder: Number(row.sort_order),
      lastUrl: String(row.last_url),
      zoomFactor: Number(row.zoom_factor),
      authState: String(row.auth_state) as AuthState,
      authCheckedAtUtc: row.auth_checked_at === null ? null : Number(row.auth_checked_at),
      sessionEpoch: Number(row.session_epoch),
      cooldownUntilUtc:
        row.cooldown_until === null || row.cooldown_until === undefined ? null : Number(row.cooldown_until),
      cooldownNote: row.cooldown_note === null || row.cooldown_note === undefined ? null : String(row.cooldown_note),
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
    const row = this.conn().prepare('SELECT * FROM profiles WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined
    return row ? this.mapProfile(row) : null
  }

  createProfileTransactional(input: {
    alias: string
    avatarColor: string
    icon: ProfileIconName
    lastUrl?: string
    zoomFactor?: number
    authState?: AuthState
    sourceLegacyId?: string | null
  }): ProfileRecord {
    const trimmed = input.alias.trim()
    if (trimmed.length < 1 || trimmed.length > 50) {
      throw new Error('Alias profil wajib 1–50 karakter')
    }
    const db = this.conn()
    const now = Date.now()
    db.exec('BEGIN IMMEDIATE;')
    try {
      if (input.sourceLegacyId) {
        const dupLegacy = db
          .prepare('SELECT * FROM profiles WHERE source_legacy_id = ?')
          .get(input.sourceLegacyId) as Record<string, unknown> | undefined
        if (dupLegacy) {
          db.exec('COMMIT;')
          return this.mapProfile(dupLegacy)
        }
      }

      const countRow = db.prepare('SELECT COUNT(*) AS c FROM profiles').get() as { c: number }
      if (countRow.c >= MAX_PROFILES) {
        throw new Error(`Batas maksimal ${MAX_PROFILES} akun telah tercapai`)
      }

      const dupAlias = db.prepare('SELECT id FROM profiles WHERE alias = ? COLLATE NOCASE').get(trimmed)
      if (dupAlias) {
        throw new Error(`Alias “${trimmed}” sudah dipakai`)
      }

      const maxOrder = db.prepare('SELECT COALESCE(MAX(sort_order), -1) AS m FROM profiles').get() as { m: number }
      const id = randomUUID()
      db.prepare(
        `INSERT INTO profiles (
          id, alias, avatar_color, icon, sort_order, last_url, zoom_factor,
          auth_state, auth_checked_at, session_epoch, cooldown_until, cooldown_note,
          last_used_at, created_at, updated_at, source_legacy_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, 1, NULL, NULL, NULL, ?, ?, ?)`
      ).run(
        id,
        trimmed,
        input.avatarColor,
        input.icon,
        maxOrder.m + 1,
        input.lastUrl ?? DEFAULT_MUSE_URL,
        clampZoom(input.zoomFactor ?? 1),
        input.authState ?? 'login_required',
        now,
        now,
        input.sourceLegacyId ?? null
      )
      db.exec('COMMIT;')
      return this.getProfile(id)!
    } catch (err) {
      db.exec('ROLLBACK;')
      throw err
    }
  }

  updateProfile(
    id: string,
    patch: Partial<Pick<ProfileRecord, 'alias' | 'avatarColor' | 'icon' | 'sortOrder' | 'lastUrl' | 'zoomFactor' | 'lastUsedAtUtc'>>
  ): ProfileRecord {
    const existing = this.getProfile(id)
    if (!existing) throw new Error('Profil tidak ditemukan')

    const nextAlias = patch.alias !== undefined ? patch.alias.trim() : existing.alias
    if (nextAlias.length < 1 || nextAlias.length > 50) throw new Error('Alias profil wajib 1–50 karakter')
    if (nextAlias.toLowerCase() !== existing.alias.toLowerCase()) {
      const dup = this.conn()
        .prepare('SELECT id FROM profiles WHERE alias = ? COLLATE NOCASE AND id != ?')
        .get(nextAlias, id)
      if (dup) throw new Error(`Alias “${nextAlias}” sudah dipakai`)
    }

    const now = Date.now()
    this.conn()
      .prepare(
        `UPDATE profiles
         SET alias=?, avatar_color=?, icon=?, sort_order=?, last_url=?, zoom_factor=?, last_used_at=?, updated_at=?
         WHERE id=?`
      )
      .run(
        nextAlias,
        patch.avatarColor ?? existing.avatarColor,
        patch.icon ?? existing.icon,
        patch.sortOrder ?? existing.sortOrder,
        patch.lastUrl ?? existing.lastUrl,
        patch.zoomFactor !== undefined ? clampZoom(patch.zoomFactor) : existing.zoomFactor,
        patch.lastUsedAtUtc !== undefined ? patch.lastUsedAtUtc : existing.lastUsedAtUtc,
        now,
        id
      )
    return this.getProfile(id)!
  }

  setProfileAuthState(id: string, authState: AuthState, opts?: { bumpSessionEpoch?: boolean }): ProfileRecord {
    const existing = this.getProfile(id)
    if (!existing) throw new Error('Profil tidak ditemukan')
    const now = Date.now()
    const nextEpoch = opts?.bumpSessionEpoch ? existing.sessionEpoch + 1 : existing.sessionEpoch
    this.conn()
      .prepare('UPDATE profiles SET auth_state=?, auth_checked_at=?, session_epoch=?, updated_at=? WHERE id=?')
      .run(authState, now, nextEpoch, now, id)
    return this.getProfile(id)!
  }

  setProfileCooldown(id: string, cooldownUntilUtc: number | null, note: string | null = null): ProfileRecord {
    const existing = this.getProfile(id)
    if (!existing) throw new Error('Profil tidak ditemukan')
    const now = Date.now()
    this.conn()
      .prepare('UPDATE profiles SET cooldown_until=?, cooldown_note=?, updated_at=? WHERE id=?')
      .run(cooldownUntilUtc, note, now, id)
    return this.getProfile(id)!
  }

  deleteProfileTransactional(id: string, opts: { deleteMedia: boolean }): void {
    const existing = this.getProfile(id)
    if (!existing) return
    const db = this.conn()
    db.exec('BEGIN IMMEDIATE;')
    try {
      if (opts.deleteMedia) {
        db.prepare('DELETE FROM media WHERE profile_id = ?').run(id)
      } else {
        db.prepare('UPDATE media SET profile_id = NULL, detached_from_alias = ? WHERE profile_id = ?').run(
          existing.alias,
          id
        )
      }
      db.prepare('UPDATE studio_shots SET assigned_profile_id = NULL WHERE assigned_profile_id = ?').run(id)
      db.prepare('DELETE FROM profiles WHERE id = ?').run(id)
      db.exec('COMMIT;')
    } catch (err) {
      db.exec('ROLLBACK;')
      throw err
    }
  }

  // -------------------------------------------------------------------------
  // Cinema Studio Projects & Shots
  // -------------------------------------------------------------------------

  private mapProject(row: Record<string, unknown>): StudioProject {
    return {
      id: String(row.id),
      name: String(row.name),
      description: String(row.description ?? ''),
      defaultAspectRatio: String(row.default_aspect_ratio) as AspectRatio,
      defaultDurationSec: Number(row.default_duration_sec) as ShotDuration,
      createdAtUtc: Number(row.created_at_utc),
      updatedAtUtc: Number(row.updated_at_utc)
    }
  }

  private resolveRefsForSpec(spec: ShotSpec): ResolvedRefInput[] {
    const refs: ResolvedRefInput[] = []
    for (const r of spec.references) {
      const m = this.getMediaById(r.mediaId)
      if (!m) continue
      const kind: 'image' | 'video' | 'audio' =
        m.mediaKind === 'video' ? 'video' : m.mediaKind === 'audio' ? 'audio' : 'image'
      refs.push({
        mediaId: m.id,
        fileName: m.originalName,
        kind,
        role: r.role
      })
    }
    return refs
  }

  private mapShot(row: Record<string, unknown>): StudioShot {
    let spec: ShotSpec
    try {
      spec = { ...createDefaultShotSpec(), ...(JSON.parse(String(row.spec_json)) as Partial<ShotSpec>) }
    } catch {
      spec = createDefaultShotSpec()
    }
    return {
      id: String(row.id),
      projectId: String(row.project_id),
      orderIndex: Number(row.order_index),
      title: String(row.title),
      status: String(row.status) as ShotStatus,
      spec,
      compiledPrompt: String(row.compiled_prompt),
      customPromptOverride: row.custom_prompt_override === null ? null : String(row.custom_prompt_override),
      assignedProfileId: row.assigned_profile_id === null ? null : String(row.assigned_profile_id),
      outputMediaId: row.output_media_id === null ? null : String(row.output_media_id),
      createdAtUtc: Number(row.created_at_utc),
      updatedAtUtc: Number(row.updated_at_utc)
    }
  }

  listProjects(): StudioProject[] {
    const rows = this.conn()
      .prepare('SELECT * FROM studio_projects ORDER BY updated_at_utc DESC, created_at_utc DESC')
      .all() as Array<Record<string, unknown>>
    return rows.map((r) => this.mapProject(r))
  }

  getProject(id: string): StudioProject | null {
    const row = this.conn().prepare('SELECT * FROM studio_projects WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined
    return row ? this.mapProject(row) : null
  }

  createProject(input: {
    name: string
    description?: string
    defaultAspectRatio?: AspectRatio
    defaultDurationSec?: ShotDuration
  }): StudioProject {
    const id = randomUUID()
    const now = Date.now()
    this.conn()
      .prepare(
        `INSERT INTO studio_projects (id, name, description, default_aspect_ratio, default_duration_sec, created_at_utc, updated_at_utc)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.name.trim(),
        input.description ?? '',
        input.defaultAspectRatio ?? '16:9',
        input.defaultDurationSec ?? 10,
        now,
        now
      )
    return this.getProject(id)!
  }

  updateProject(
    id: string,
    patch: Partial<Pick<StudioProject, 'name' | 'description' | 'defaultAspectRatio' | 'defaultDurationSec'>>
  ): StudioProject {
    const existing = this.getProject(id)
    if (!existing) throw new Error('Proyek tidak ditemukan')
    const now = Date.now()
    this.conn()
      .prepare(
        `UPDATE studio_projects
         SET name=?, description=?, default_aspect_ratio=?, default_duration_sec=?, updated_at_utc=?
         WHERE id=?`
      )
      .run(
        patch.name !== undefined ? patch.name.trim() : existing.name,
        patch.description ?? existing.description,
        patch.defaultAspectRatio ?? existing.defaultAspectRatio,
        patch.defaultDurationSec ?? existing.defaultDurationSec,
        now,
        id
      )
    return this.getProject(id)!
  }

  deleteProject(id: string): void {
    this.conn().prepare('DELETE FROM studio_projects WHERE id = ?').run(id)
  }

  listShots(projectId?: string): StudioShot[] {
    const rows = projectId
      ? (this.conn()
          .prepare('SELECT * FROM studio_shots WHERE project_id = ? ORDER BY order_index ASC, created_at_utc ASC')
          .all(projectId) as Array<Record<string, unknown>>)
      : (this.conn()
          .prepare('SELECT * FROM studio_shots ORDER BY project_id ASC, order_index ASC, created_at_utc ASC')
          .all() as Array<Record<string, unknown>>)
    return rows.map((r) => this.mapShot(r))
  }

  getShot(id: string): StudioShot | null {
    const row = this.conn().prepare('SELECT * FROM studio_shots WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined
    return row ? this.mapShot(row) : null
  }

  createShot(input: { projectId: string; title: string; spec?: ShotSpec }): StudioShot {
    const project = this.getProject(input.projectId)
    if (!project) throw new Error('Proyek tidak ditemukan')
    const spec: ShotSpec = input.spec ?? {
      ...createDefaultShotSpec(),
      aspectRatio: project.defaultAspectRatio,
      durationSec: project.defaultDurationSec
    }
    const compiled = compileMusePrompt(spec, this.resolveRefsForSpec(spec))
    const maxOrder = this.conn()
      .prepare('SELECT COALESCE(MAX(order_index), -1) AS m FROM studio_shots WHERE project_id = ?')
      .get(input.projectId) as { m: number }
    const id = randomUUID()
    const now = Date.now()
    this.conn()
      .prepare(
        `INSERT INTO studio_shots (
          id, project_id, order_index, title, status, spec_json, compiled_prompt,
          custom_prompt_override, assigned_profile_id, output_media_id, created_at_utc, updated_at_utc
        ) VALUES (?, ?, ?, ?, 'draft', ?, ?, NULL, NULL, NULL, ?, ?)`
      )
      .run(id, input.projectId, maxOrder.m + 1, input.title.trim(), JSON.stringify(spec), compiled.prompt, now, now)
    this.conn().prepare('UPDATE studio_projects SET updated_at_utc=? WHERE id=?').run(now, input.projectId)
    return this.getShot(id)!
  }

  updateShot(
    id: string,
    patch: Partial<Pick<StudioShot, 'title' | 'status' | 'spec' | 'customPromptOverride' | 'assignedProfileId' | 'outputMediaId'>>
  ): StudioShot {
    const existing = this.getShot(id)
    if (!existing) throw new Error('Shot tidak ditemukan')
    const nextSpec = patch.spec ?? existing.spec
    const compiled = compileMusePrompt(nextSpec, this.resolveRefsForSpec(nextSpec))
    const now = Date.now()
    this.conn()
      .prepare(
        `UPDATE studio_shots
         SET title=?, status=?, spec_json=?, compiled_prompt=?, custom_prompt_override=?,
             assigned_profile_id=?, output_media_id=?, updated_at_utc=?
         WHERE id=?`
      )
      .run(
        patch.title !== undefined ? patch.title.trim() : existing.title,
        patch.status ?? existing.status,
        JSON.stringify(nextSpec),
        compiled.prompt,
        patch.customPromptOverride !== undefined ? patch.customPromptOverride : existing.customPromptOverride,
        patch.assignedProfileId !== undefined ? patch.assignedProfileId : existing.assignedProfileId,
        patch.outputMediaId !== undefined ? patch.outputMediaId : existing.outputMediaId,
        now,
        id
      )
    this.conn().prepare('UPDATE studio_projects SET updated_at_utc=? WHERE id=?').run(now, existing.projectId)
    return this.getShot(id)!
  }

  duplicateShot(id: string): StudioShot {
    const existing = this.getShot(id)
    if (!existing) throw new Error('Shot tidak ditemukan')
    return this.createShot({
      projectId: existing.projectId,
      title: `${existing.title} (Salinan)`.slice(0, 80),
      spec: existing.spec
    })
  }

  reorderShot(shotId: string, direction: 'up' | 'down'): void {
    const target = this.getShot(shotId)
    if (!target) return
    const list = this.listShots(target.projectId)
    const idx = list.findIndex((s) => s.id === shotId)
    if (idx < 0) return
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1
    if (swapIdx < 0 || swapIdx >= list.length) return
    const db = this.conn()
    db.exec('BEGIN IMMEDIATE;')
    try {
      const a = list[idx]
      const b = list[swapIdx]
      db.prepare('UPDATE studio_shots SET order_index=? WHERE id=?').run(swapIdx, a.id)
      db.prepare('UPDATE studio_shots SET order_index=? WHERE id=?').run(idx, b.id)
      db.exec('COMMIT;')
    } catch (err) {
      db.exec('ROLLBACK;')
      throw err
    }
  }

  deleteShot(id: string): void {
    this.conn().prepare('DELETE FROM studio_shots WHERE id = ?').run(id)
  }

  linkOutputMediaToShot(mediaId: string, shotId: string): void {
    const now = Date.now()
    this.conn().prepare('UPDATE media SET shot_id=? WHERE id=?').run(shotId, mediaId)
    this.conn()
      .prepare("UPDATE studio_shots SET output_media_id=?, status='done', updated_at_utc=? WHERE id=?")
      .run(mediaId, now, shotId)
  }

  // -------------------------------------------------------------------------
  // Media Vault
  // -------------------------------------------------------------------------

  private mapMedia(row: Record<string, unknown>): MediaItem {
    const id = String(row.id)
    return {
      id,
      profileId: row.profile_id === null ? null : String(row.profile_id),
      shotId: row.shot_id === null || row.shot_id === undefined ? null : String(row.shot_id),
      assetKind: (row.asset_kind ? String(row.asset_kind) : 'output') as AssetKind,
      mediaKind: (row.media_kind ? String(row.media_kind) : 'video') as MediaKind,
      detachedFromAlias: row.detached_from_alias === null ? null : String(row.detached_from_alias),
      relativePath: String(row.relative_path),
      originalName: String(row.original_name),
      mimeType: row.mime_type === null ? null : String(row.mime_type),
      sizeBytes: Number(row.size_bytes),
      sha256: String(row.sha256),
      downloadState: String(row.download_state) as DownloadState,
      vaultUrl: `muse-vault://media/${id}`,
      createdAtUtc: Number(row.created_at_utc)
    }
  }

  listMedia(): MediaItem[] {
    const rows = this.conn()
      .prepare('SELECT * FROM media ORDER BY created_at_utc DESC')
      .all() as Array<Record<string, unknown>>
    return rows.map((r) => this.mapMedia(r))
  }

  getMediaById(id: string): MediaItem | null {
    const row = this.conn().prepare('SELECT * FROM media WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined
    return row ? this.mapMedia(row) : null
  }

  findMediaByHash(sha256: string): MediaItem | null {
    const row = this.conn().prepare('SELECT * FROM media WHERE sha256 = ? LIMIT 1').get(sha256) as
      | Record<string, unknown>
      | undefined
    return row ? this.mapMedia(row) : null
  }

  insertMedia(input: Omit<MediaItem, 'id' | 'vaultUrl' | 'existsOnDisk' | 'createdAtUtc'>): MediaItem {
    const id = randomUUID()
    const now = Date.now()
    this.conn()
      .prepare(
        `INSERT INTO media (
          id, profile_id, shot_id, asset_kind, media_kind, detached_from_alias,
          relative_path, original_name, mime_type, size_bytes, sha256, download_state, created_at_utc
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.profileId,
        input.shotId,
        input.assetKind,
        input.mediaKind,
        input.detachedFromAlias,
        input.relativePath,
        input.originalName,
        input.mimeType,
        input.sizeBytes,
        input.sha256,
        input.downloadState,
        now
      )
    return this.getMediaById(id)!
  }

  deleteMediaRecord(mediaId: string): MediaItem | null {
    const existing = this.getMediaById(mediaId)
    if (!existing) return null
    this.conn().prepare('UPDATE studio_shots SET output_media_id = NULL WHERE output_media_id = ?').run(mediaId)
    this.conn().prepare('DELETE FROM media WHERE id = ?').run(mediaId)
    return existing
  }

  // -------------------------------------------------------------------------
  // Backups
  // -------------------------------------------------------------------------

  listBackups(): BackupRecord[] {
    const rows = this.conn()
      .prepare('SELECT * FROM backups ORDER BY created_at_utc DESC')
      .all() as Array<Record<string, unknown>>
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

  exportBackupPayload(): Record<string, unknown> {
    return {
      schemaVersion: SCHEMA_VERSION,
      exportedAtUtc: Date.now(),
      settings: this.getSettings(),
      profiles: this.conn().prepare('SELECT * FROM profiles').all(),
      studio_projects: this.conn().prepare('SELECT * FROM studio_projects').all(),
      studio_shots: this.conn().prepare('SELECT * FROM studio_shots').all(),
      media: this.conn().prepare('SELECT * FROM media').all()
    }
  }

  restoreBackupPayload(
    payload: Record<string, unknown>,
    opts: { profiles?: boolean; studio?: boolean; settings?: boolean }
  ): void {
    const db = this.conn()
    db.exec('BEGIN IMMEDIATE;')
    try {
      if (opts.settings && payload.settings) {
        const merged = storedSettingsSchema.parse({ ...createDefaultSettings(), ...(payload.settings as object) })
        db.prepare('INSERT INTO settings (id, json) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET json = excluded.json').run(
          JSON.stringify(merged)
        )
      }

      if (opts.profiles && Array.isArray(payload.profiles)) {
        const stmt = db.prepare(
          `INSERT INTO profiles (
            id, alias, avatar_color, icon, sort_order, last_url, zoom_factor,
            auth_state, auth_checked_at, session_epoch, cooldown_until, cooldown_note,
            last_used_at, created_at, updated_at, source_legacy_id
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 'login_required', NULL, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            alias=excluded.alias, avatar_color=excluded.avatar_color, icon=excluded.icon,
            sort_order=excluded.sort_order, last_url=excluded.last_url, zoom_factor=excluded.zoom_factor,
            cooldown_until=excluded.cooldown_until, cooldown_note=excluded.cooldown_note, updated_at=excluded.updated_at`
        )
        for (const r of payload.profiles as Array<Record<string, unknown>>) {
          stmt.run(
            String(r.id),
            String(r.alias),
            String(r.avatar_color),
            String(r.icon ?? 'initials'),
            Number(r.sort_order ?? 0),
            String(r.last_url ?? DEFAULT_MUSE_URL),
            Number(r.zoom_factor ?? 1),
            Number(r.session_epoch ?? 1),
            r.cooldown_until === undefined || r.cooldown_until === null ? null : Number(r.cooldown_until),
            r.cooldown_note === undefined || r.cooldown_note === null ? null : String(r.cooldown_note),
            r.last_used_at === undefined || r.last_used_at === null ? null : Number(r.last_used_at),
            Number(r.created_at ?? Date.now()),
            Number(r.updated_at ?? Date.now()),
            r.source_legacy_id === undefined || r.source_legacy_id === null ? null : String(r.source_legacy_id)
          )
        }
      }

      if (opts.studio) {
        if (Array.isArray(payload.studio_projects)) {
          const pStmt = db.prepare(
            `INSERT INTO studio_projects (id, name, description, default_aspect_ratio, default_duration_sec, created_at_utc, updated_at_utc)
             VALUES (?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET name=excluded.name, description=excluded.description,
               default_aspect_ratio=excluded.default_aspect_ratio, default_duration_sec=excluded.default_duration_sec, updated_at_utc=excluded.updated_at_utc`
          )
          for (const p of payload.studio_projects as Array<Record<string, unknown>>) {
            pStmt.run(
              String(p.id),
              String(p.name),
              String(p.description ?? ''),
              String(p.default_aspect_ratio ?? '16:9'),
              Number(p.default_duration_sec ?? 10),
              Number(p.created_at_utc ?? Date.now()),
              Number(p.updated_at_utc ?? Date.now())
            )
          }
        }
        if (Array.isArray(payload.studio_shots)) {
          const sStmt = db.prepare(
            `INSERT INTO studio_shots (
              id, project_id, order_index, title, status, spec_json, compiled_prompt,
              custom_prompt_override, assigned_profile_id, output_media_id, created_at_utc, updated_at_utc
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET title=excluded.title, status=excluded.status, spec_json=excluded.spec_json,
              compiled_prompt=excluded.compiled_prompt, custom_prompt_override=excluded.custom_prompt_override, updated_at_utc=excluded.updated_at_utc`
          )
          for (const s of payload.studio_shots as Array<Record<string, unknown>>) {
            sStmt.run(
              String(s.id),
              String(s.project_id),
              Number(s.order_index ?? 0),
              String(s.title),
              String(s.status ?? 'draft'),
              String(s.spec_json),
              String(s.compiled_prompt),
              s.custom_prompt_override === undefined || s.custom_prompt_override === null ? null : String(s.custom_prompt_override),
              s.assigned_profile_id === undefined || s.assigned_profile_id === null ? null : String(s.assigned_profile_id),
              s.output_media_id === undefined || s.output_media_id === null ? null : String(s.output_media_id),
              Number(s.created_at_utc ?? Date.now()),
              Number(s.updated_at_utc ?? Date.now())
            )
          }
        }
      }

      db.exec('COMMIT;')
    } catch (err) {
      db.exec('ROLLBACK;')
      throw err
    }
  }
}
