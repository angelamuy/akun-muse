import { createHash, randomUUID } from 'node:crypto'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { AUTO_BACKUP_INTERVAL_MS, AUTO_BACKUP_KEEP_COUNT, SCHEMA_VERSION } from '../../shared/constants'
import type { BackupRecord } from '../../shared/types'
import type { AppDatabase } from '../db/database'
import { decryptPortablePayload, encryptPortablePayload, isEncryptedEnvelope } from './crypto-helper'

function sha256(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex')
}

export class BackupManager {
  readonly backupsDir: string
  private readonly db: AppDatabase
  private readonly now: () => number

  constructor(db: AppDatabase, backupsDir: string, now: () => number = () => Date.now()) {
    this.db = db
    this.backupsDir = backupsDir
    this.now = now
  }

  async createBackup(opts: {
    kind: BackupRecord['kind']
    passphrase?: string
    label?: string
    pinnedForUpdate?: boolean
    includeMediaIds?: string[]
  }): Promise<BackupRecord> {
    await fs.mkdir(this.backupsDir, { recursive: true })
    const nowUtc = this.now()
    const id = randomUUID()
    const payloadObj: Record<string, unknown> = {
      ...this.db.exportBackupPayload(),
      label: opts.label ?? opts.kind,
      includedMediaIds: opts.includeMediaIds ?? []
    }
    const plainJson = JSON.stringify(payloadObj)
    const encrypted = Boolean(opts.passphrase)

    const content = encrypted ? encryptPortablePayload(plainJson, opts.passphrase!) : plainJson
    const ext = encrypted ? 'ambak.enc' : 'ambak.json'
    const fileName = `backup-${opts.kind}-${nowUtc}-${id.slice(0, 8)}.${ext}`
    const filePath = path.join(this.backupsDir, fileName)
    const tmpPath = `${filePath}.tmp`

    const handle = await fs.open(tmpPath, 'w')
    try {
      await handle.writeFile(content, 'utf8')
      await handle.sync()
    } finally {
      await handle.close()
    }
    await fs.rename(tmpPath, filePath)

    const readBack = await fs.readFile(filePath, 'utf8')
    const checksum = sha256(readBack)
    const verifiedPlain = encrypted ? decryptPortablePayload(readBack, opts.passphrase!) : readBack
    const parsed = JSON.parse(verifiedPlain) as { schemaVersion?: number }
    if (parsed.schemaVersion !== SCHEMA_VERSION) {
      await fs.rm(filePath, { force: true }).catch(() => undefined)
      throw new Error('Verifikasi cadangan gagal: versi skema tidak cocok')
    }

    const record: BackupRecord = {
      id,
      filePath,
      kind: opts.kind,
      schemaVersion: SCHEMA_VERSION,
      sha256: checksum,
      scopeJson: JSON.stringify({
        profiles: Array.isArray(payloadObj.profiles) ? payloadObj.profiles.length : 0,
        projects: Array.isArray(payloadObj.studio_projects) ? payloadObj.studio_projects.length : 0,
        shots: Array.isArray(payloadObj.studio_shots) ? payloadObj.studio_shots.length : 0,
        mediaRefs: opts.includeMediaIds?.length ?? 0
      }),
      encrypted,
      verified: true,
      pinnedForUpdate: Boolean(opts.pinnedForUpdate),
      createdAtUtc: nowUtc
    }

    this.db.insertBackup(record)
    if (opts.kind === 'auto') {
      this.db.setMeta('last_auto_backup_at', String(nowUtc))
      await this.rotateAutoBackups()
    }
    return record
  }

  async rotateAutoBackups(): Promise<number> {
    const autoBackups = this.db
      .listBackups()
      .filter((b) => b.kind === 'auto' && b.verified && !b.pinnedForUpdate)
      .sort((a, b) => b.createdAtUtc - a.createdAtUtc)

    let removed = 0
    if (autoBackups.length > AUTO_BACKUP_KEEP_COUNT) {
      const toDelete = autoBackups.slice(AUTO_BACKUP_KEEP_COUNT)
      for (const rec of toDelete) {
        await fs.rm(rec.filePath, { force: true }).catch(() => undefined)
        this.db.deleteBackupRecord(rec.id)
        removed++
      }
    }
    return removed
  }

  async maybeRunScheduledAutoBackup(): Promise<BackupRecord | null> {
    if (this.db.listProfiles().length === 0) return null
    const lastStr = this.db.getMeta('last_auto_backup_at')
    const lastAt = lastStr ? Number(lastStr) : 0
    if (this.now() - lastAt < AUTO_BACKUP_INTERVAL_MS) return null
    try {
      return await this.createBackup({ kind: 'auto', label: 'auto-daily' })
    } catch {
      return null
    }
  }

  async exportEncryptedToFile(
    destPath: string,
    passphrase: string,
    includeMediaIds: string[] = []
  ): Promise<BackupRecord> {
    const rec = await this.createBackup({
      kind: 'manual',
      passphrase,
      label: 'export:encrypted',
      includeMediaIds
    })
    await fs.copyFile(rec.filePath, destPath)
    return rec
  }

  async restoreFromBackup(
    backupId: string,
    opts: { passphrase?: string; profiles?: boolean; studio?: boolean; settings?: boolean }
  ): Promise<{ ok: boolean; message: string }> {
    const rec = this.db.listBackups().find((b) => b.id === backupId)
    if (!rec) return { ok: false, message: 'Cadangan tidak ditemukan.' }

    const raw = await fs.readFile(rec.filePath, 'utf8')
    if (sha256(raw) !== rec.sha256) {
      return { ok: false, message: 'Integritas file cadangan rusak (checksum SHA-256 tidak cocok).' }
    }

    let plain: string
    if (rec.encrypted || isEncryptedEnvelope(raw)) {
      if (!opts.passphrase) return { ok: false, message: 'Kata sandi diperlukan untuk membuka cadangan terenkripsi.' }
      try {
        plain = decryptPortablePayload(raw, opts.passphrase)
      } catch {
        return { ok: false, message: 'Kata sandi salah atau file cadangan rusak.' }
      }
    } else {
      plain = raw
    }

    const payload = JSON.parse(plain) as Record<string, unknown>
    const ver = Number(payload.schemaVersion)
    if (ver !== 1 && ver !== 2 && ver !== SCHEMA_VERSION) {
      return { ok: false, message: `Versi skema cadangan (${ver}) tidak kompatibel.` }
    }

    await this.createBackup({ kind: 'pre_change', label: 'before-restore' })
    this.db.restoreBackupPayload(payload, opts)
    return { ok: true, message: 'Pemulihan selesai. Sesi login & cookie tetap tidak diubah.' }
  }
}
