import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, test } from 'vitest'
import { BackupManager } from '../src/main/core/backup-manager'
import { decryptPortablePayload, encryptPortablePayload } from '../src/main/core/crypto-helper'
import { SanitizedLogger } from '../src/main/core/logger'
import { MediaManager } from '../src/main/core/media-manager'
import { MigrationManager } from '../src/main/core/migration-manager'
import { AppDatabase } from '../src/main/db/database'

const tempDirs: string[] = []

function setupWorkspace() {
  const dir = mkdtempSync(join(tmpdir(), 'akun-muse-v3-core-'))
  tempDirs.push(dir)
  const db = new AppDatabase(join(dir, 'db.sqlite'))
  db.open()
  return { dir, db }
}

afterEach(() => {
  for (const d of tempDirs.splice(0)) rmSync(d, { recursive: true, force: true })
})

describe('MediaManager — atomic import, collision-free rename & SHA-256 dedup', () => {
  test('impor berulang isi sama terdeduplikasi, nama sama isi beda diberi akhiran (2)', async () => {
    const { dir, db } = setupWorkspace()
    const media = new MediaManager(db, join(dir, 'media'))
    const p1 = db.createProfileTransactional({ alias: 'Alpha', avatarColor: '#4F46E5', icon: 'initials' })

    const srcA = join(dir, 'klip.mp4')
    writeFileSync(srcA, 'video-bytes-A')
    const r1 = await media.importFileAtomic(srcA, { profileId: p1.id, assetKind: 'output' })
    expect(r1.ok).toBe(true)
    expect(r1.deduplicated).toBe(false)
    expect(r1.item?.vaultUrl).toContain('muse-vault://media/')

    const r2 = await media.importFileAtomic(srcA, { profileId: p1.id, assetKind: 'output' })
    expect(r2.ok).toBe(true)
    expect(r2.deduplicated).toBe(true)

    const srcB = join(dir, 'other', 'klip.mp4')
    mkdirSync(join(dir, 'other'), { recursive: true })
    writeFileSync(srcB, 'video-bytes-B')
    const r3 = await media.importFileAtomic(srcB, { profileId: p1.id, assetKind: 'output' })
    expect(r3.ok).toBe(true)
    expect(r3.item?.relativePath).toContain('klip (2).mp4')
    db.close()
  })
})

describe('SanitizedLogger & AES-256-GCM', () => {
  test('logger menyamarkan ID & enkripsi portable menolak sandi salah', async () => {
    const { dir, db } = setupWorkspace()
    const logger = new SanitizedLogger(join(dir, 'logs'), () => 1_800_000_000_000)
    await logger.log('studio.launch', { profileId: 'secret-profile-id' })
    const preview = await logger.preview()
    expect(preview.lines[0]).not.toContain('secret-profile-id')

    const enc = encryptPortablePayload('{"hello":"muse"}', 'sandi-kuat-123')
    expect(decryptPortablePayload(enc, 'sandi-kuat-123')).toBe('{"hello":"muse"}')
    expect(() => decryptPortablePayload(enc, 'salah')).toThrow()
    db.close()
  })
})

describe('MigrationManager — auto-import v1 sekali jalan tanpa mengubah sumber', () => {
  test('mengimpor profil v1 otomatis sekali dan tidak mengimpor ulang setelah dihapus', async () => {
    const { dir, db } = setupWorkspace()
    const legacyDir = join(dir, 'legacy')
    mkdirSync(legacyDir, { recursive: true })
    const legacyFile = join(legacyDir, 'workspace-data.json')
    const orig = JSON.stringify({
      schemaVersion: 1,
      folders: [],
      profiles: [{ id: 'old-1', folderId: null, name: 'Akun Lama', avatarColor: '#0064E0' }]
    })
    writeFileSync(legacyFile, orig, 'utf8')

    const backups = new BackupManager(db, join(dir, 'backups'))
    const migration = new MigrationManager(db, backups, legacyDir)

    const r1 = await migration.autoImportLegacyOnFirstLaunch()
    expect(r1?.importedCount).toBe(1)
    expect(db.listProfiles()).toHaveLength(1)
    expect(readFileSync(legacyFile, 'utf8')).toBe(orig)

    db.deleteProfileTransactional(db.listProfiles()[0].id, { deleteMedia: false })
    expect(await migration.autoImportLegacyOnFirstLaunch()).toBeNull()
    expect(db.listProfiles()).toHaveLength(0)
    db.close()
  })
})

describe('BackupManager — rotasi 7 cadangan valid & restorasi selektif', () => {
  test('8 cadangan otomatis menyisakan 7 terbaru & skip backup kosong 0 profil', async () => {
    const { dir, db } = setupWorkspace()
    let t = 1_700_000_000_000
    const backups = new BackupManager(db, join(dir, 'backups'), () => (t += 10_000))

    expect(await backups.maybeRunScheduledAutoBackup()).toBeNull()

    const p1 = db.createProfileTransactional({ alias: 'Original', avatarColor: '#4F46E5', icon: 'initials' })
    for (let i = 0; i < 8; i++) {
      await backups.createBackup({ kind: 'auto' })
    }
    const autoList = db.listBackups().filter((b) => b.kind === 'auto')
    expect(autoList).toHaveLength(7)

    db.updateProfile(p1.id, { alias: 'Diubah' })
    const res = await backups.restoreFromBackup(autoList[0].id, { profiles: true, studio: true, settings: false })
    expect(res.ok).toBe(true)
    expect(db.listProfiles()[0].alias).toBe('Original')
    db.close()
  })
})
