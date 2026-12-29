import { existsSync } from 'node:fs'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import { DEFAULT_MUSE_URL, LEGACY_WORKSPACE_FILE, MAX_PROFILES, clampZoom, deriveAvatarColor } from '../../shared/constants'
import type { LegacyProfileEntry, MigrationPreview, MigrationResult } from '../../shared/types'
import type { AppDatabase } from '../db/database'
import type { BackupManager } from './backup-manager'

const legacyWorkspaceSchema = z.object({
  schemaVersion: z.literal(1),
  folders: z.array(z.object({ id: z.string(), name: z.string() })).default([]),
  profiles: z.array(
    z.object({
      id: z.string().min(1),
      folderId: z.string().nullable().default(null),
      name: z.string().trim().min(1),
      avatarColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
      lastUrl: z.string().optional(),
      zoomFactor: z.number().optional()
    })
  )
})

/**
 * MG-01: Migrasi aman dari instalasi lama `%APPDATA%\Akun Muse\workspace-data.json`.
 * - Tidak pernah mengubah atau menghapus berkas/direktori sumber.
 * - Tidak pernah menyalin bahan autentikasi / cookie antar-runtime.
 * - Idempoten (impor ulang mengenali `sourceLegacyId`).
 * - Menghormati batas 20 profil dan membuat cadangan pra-perubahan (BK-01).
 */
export class MigrationManager {
  private readonly db: AppDatabase
  private readonly backups: BackupManager
  private readonly defaultLegacyDir: string

  constructor(db: AppDatabase, backups: BackupManager, defaultLegacyDir: string) {
    this.db = db
    this.backups = backups
    this.defaultLegacyDir = defaultLegacyDir
  }

  getDefaultSourcePath(): string {
    return path.join(this.defaultLegacyDir, LEGACY_WORKSPACE_FILE)
  }

  hasDefaultLegacySource(): boolean {
    return existsSync(this.getDefaultSourcePath())
  }

  async inspect(customPath?: string): Promise<MigrationPreview> {
    const sourcePath = customPath || this.getDefaultSourcePath()
    const existingProfiles = this.db.listProfiles()
    const remainingSlots = Math.max(0, MAX_PROFILES - existingProfiles.length)

    if (!existsSync(sourcePath)) {
      return {
        sourcePath,
        supported: false,
        reason: 'File sumber migrasi tidak ditemukan.',
        currentCount: existingProfiles.length,
        maxProfiles: MAX_PROFILES,
        remainingSlots,
        entries: [],
        mediaCountRecognized: 0,
        unsupportedNotes: []
      }
    }

    let parsed: z.infer<typeof legacyWorkspaceSchema>
    try {
      const rawText = await fs.readFile(sourcePath, 'utf8')
      parsed = legacyWorkspaceSchema.parse(JSON.parse(rawText))
    } catch {
      return {
        sourcePath,
        supported: false,
        reason: 'Format file sumber tidak didukung atau rusak. Buat profil secara manual tanpa mengubah sumber.',
        currentCount: existingProfiles.length,
        maxProfiles: MAX_PROFILES,
        remainingSlots,
        entries: [],
        mediaCountRecognized: 0,
        unsupportedNotes: ['File sumber tidak dimodifikasi.']
      }
    }

    const folderMap = new Map(parsed.folders.map((f) => [f.id, f.name]))
    const importedLegacyIds = new Set(existingProfiles.map((p) => p.sourceLegacyId).filter(Boolean) as string[])
    const existingAliases = new Set(existingProfiles.map((p) => p.alias.toLowerCase()))
    const legacyPartitionsDir = path.join(path.dirname(sourcePath), 'Partitions')

    const entries: LegacyProfileEntry[] = parsed.profiles.map((p) => {
      const alreadyImported = importedLegacyIds.has(p.id)
      const aliasConflict = !alreadyImported && existingAliases.has(p.name.trim().toLowerCase())
      const hasPartitionOnDisk = existsSync(path.join(legacyPartitionsDir, `profile_${p.id}`))
      return {
        legacyId: p.id,
        alias: p.name.trim().slice(0, 50),
        folderName: p.folderId ? (folderMap.get(p.folderId) ?? null) : null,
        avatarColor: p.avatarColor ?? deriveAvatarColor(p.name),
        lastUrl: p.lastUrl && /^https?:\/\//.test(p.lastUrl) ? p.lastUrl : DEFAULT_MUSE_URL,
        zoomFactor: clampZoom(p.zoomFactor ?? 1),
        alreadyImported,
        aliasConflict,
        hasPartitionOnDisk
      }
    })

    const unsupportedNotes = [
      'Login & cookie lama tidak disalin otomatis demi isolasi keamanan; setiap profil impor akan berstatus LOGIN REQUIRED untuk login ulang sekali.',
      'Struktur folder lama tidak dipertahankan di grup tunggal (0–20 profil).'
    ]

    return {
      sourcePath,
      supported: true,
      reason: null,
      currentCount: existingProfiles.length,
      maxProfiles: MAX_PROFILES,
      remainingSlots,
      entries,
      mediaCountRecognized: 0,
      unsupportedNotes
    }
  }

  async execute(sourcePath: string, selectedLegacyIds: string[]): Promise<MigrationResult> {
    const preview = await this.inspect(sourcePath)
    if (!preview.supported) {
      throw new Error(preview.reason ?? 'Sumber migrasi tidak didukung')
    }

    // BK-01: Jika tujuan sudah memiliki data, buat cadangan terverifikasi sebelum impor.
    let backupId: string | null = null
    if (preview.currentCount > 0) {
      const bk = await this.backups.createBackup({ kind: 'pre_change', label: 'before-migration' })
      backupId = bk.id
    }

    const selectedSet = new Set(selectedLegacyIds)
    const report: MigrationResult['report'] = []
    let importedCount = 0
    let skippedCount = 0

    for (const entry of preview.entries) {
      if (!selectedSet.has(entry.legacyId)) continue

      if (entry.alreadyImported) {
        skippedCount++
        report.push({ legacyId: entry.legacyId, alias: entry.alias, status: 'skipped_duplicate', note: 'Sudah pernah diimpor sebelumnya' })
        continue
      }

      if (entry.aliasConflict) {
        skippedCount++
        report.push({ legacyId: entry.legacyId, alias: entry.alias, status: 'skipped_conflict', note: 'Alias bertabrakan dengan profil yang sudah ada' })
        continue
      }

      if (this.db.listProfiles().length >= MAX_PROFILES) {
        skippedCount++
        report.push({ legacyId: entry.legacyId, alias: entry.alias, status: 'skipped_limit', note: `Batas maksimal ${MAX_PROFILES} profil tercapai` })
        continue
      }

      this.db.createProfileTransactional({
        alias: entry.alias,
        avatarColor: entry.avatarColor,
        icon: 'initials',
        lastUrl: entry.lastUrl,
        zoomFactor: entry.zoomFactor,
        authState: 'login_required',
        sourceLegacyId: entry.legacyId
      })
      importedCount++
      report.push({
        legacyId: entry.legacyId,
        alias: entry.alias,
        status: 'imported',
        note: 'Metadata diimpor — silakan login ulang sekali'
      })
    }

    return { importedCount, skippedCount, backupId, report }
  }

  /**
   * Impor satu kali otomatis saat peluncuran perdana v2 jika database masih kosong
   * dan berkas sumber v1 (`%APPDATA%\Akun Muse\workspace-data.json`) tersedia.
   * Sumber asli tidak pernah diubah/dihapus dan cookie tidak pernah disalin.
   */
  async autoImportLegacyOnFirstLaunch(): Promise<MigrationResult | null> {
    if (this.db.getMeta('legacy_v1_auto_migrated') === '1') return null

    if (this.db.listProfiles().length > 0) {
      this.db.setMeta('legacy_v1_auto_migrated', '1')
      return null
    }

    if (!this.hasDefaultLegacySource()) {
      this.db.setMeta('legacy_v1_auto_migrated', '1')
      return null
    }

    const preview = await this.inspect()
    if (!preview.supported || preview.entries.length === 0) {
      this.db.setMeta('legacy_v1_auto_migrated', '1')
      return null
    }

    const res = await this.execute(
      preview.sourcePath,
      preview.entries.map((e) => e.legacyId)
    )
    this.db.setMeta('legacy_v1_auto_migrated', '1')
    return res
  }
}
