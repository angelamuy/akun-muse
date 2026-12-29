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

  /**
   * BK-01: Buat cadangan terverifikasi sebelum perubahan besar (migrasi, impor, pembaruan).
   * Jika pembuatan atau verifikasi gagal, lemparkan error agar perubahan dibatalkan.
   */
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
    const hasDrafts = Array.isArray(payloadObj.drafts) && payloadObj.drafts.length > 0

    // BK-03: Wajibkan perlindungan enkripsi bila ekspor manual memuat draf sensitif dan passphrase disediakan
    const encrypted = Boolean(opts.passphrase)
    if (opts.kind === 'manual' && hasDrafts && !opts.passphrase && opts.label?.startsWith('export:')) {
      throw new Error('Ekspor manual yang memuat draf wajib dilindungi kata sandi enkripsi')
    }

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

    // Verifikasi integritas dengan membaca kembali dan mem-parse isi file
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
        observations: Array.isArray(payloadObj.quota_observations) ? payloadObj.quota_observations.length : 0,
        drafts: Array.isArray(payloadObj.drafts) ? payloadObj.drafts.length : 0,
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

  /**
   * BK-02: Pertahankan 7 cadangan otomatis valid terbaru.
   * Hapus yang ke-8 hanya setelah cadangan baru terverifikasi, dan tunda yang dipin untuk pembaruan.
   */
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

  async exportEncryptedToFile(destPath: string, passphrase: string, includeMediaIds: string[] = []): Promise<BackupRecord> {
    const rec = await this.createBackup({
      kind: 'manual',
      passphrase,
      label: 'export:encrypted',
      includeMediaIds
    })
    await fs.copyFile(rec.filePath, destPath)
    return rec
  }

  /**
   * BK-03: Pulihkan selektif.
   * 1. Validasi integritas SHA-256 & kompatibilitas skema.
   * 2. Buat cadangan kondisi sekarang terlebih dahulu (`pre_change`).
   * 3. Terapkan dalam transaksi SQLite atomik (tanpa mengembalikan kredensial/sesi).
   */
  async restoreFromBackup(
    backupId: string,
    opts: { passphrase?: string; profiles?: boolean; stats?: boolean; drafts?: boolean; settings?: boolean }
  ): Promise<{ ok: boolean; message: string }> {
    const rec = this.db.listBackups().find((b) => b.id === backupId)
    if (!rec) return { ok: false, message: 'Cadangan tidak ditemukan' }

    const raw = await fs.readFile(rec.filePath, 'utf8')
    const actualHash = sha256(raw)
    if (actualHash !== rec.sha256) {
      return { ok: false, message: 'Integritas cadangan gagal (SHA-256 tidak cocok). Pemulihan dibatalkan.' }
    }

    let plain = raw
    if (rec.encrypted || isEncryptedEnvelope(raw)) {
      if (!opts.passphrase) return { ok: false, message: 'Masukkan kata sandi untuk membuka cadangan terenkripsi' }
      try {
        plain = decryptPortablePayload(raw, opts.passphrase)
      } catch {
        return { ok: false, message: 'Kata sandi salah atau file rusak' }
      }
    }

    const parsed = JSON.parse(plain) as Record<string, unknown>
    if (parsed.schemaVersion !== SCHEMA_VERSION) {
      return {
        ok: false,
        message: `Versi skema cadangan (${String(parsed.schemaVersion)}) tidak kompatibel dengan aplikasi ini (${SCHEMA_VERSION})`
      }
    }

    // Simpan kondisi saat ini sebelum menerapkan restorasi
    await this.createBackup({ kind: 'pre_change', label: 'before-restore' })
    this.db.applyBackupPayload(parsed, opts)
    return { ok: true, message: 'Pemulihan selesai. Sesi login perlu diperbarui karena bahan autentikasi tidak ikut dicadangkan.' }
  }
}
