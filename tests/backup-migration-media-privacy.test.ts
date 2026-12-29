import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, test } from 'vitest'
import { BackupManager } from '../src/main/core/backup-manager'
import { decryptPortablePayload, encryptPortablePayload } from '../src/main/core/crypto-helper'
import { SanitizedLogger } from '../src/main/core/logger'
import { MediaManager } from '../src/main/core/media-manager'
import { MigrationManager } from '../src/main/core/migration-manager'
import { NotificationManager } from '../src/main/core/notification-manager'
import { AppDatabase } from '../src/main/db/database'
import { buildContextContinuationPreview } from '../src/shared/context-continuation'

const cleanups: Array<{ close?: () => void; dir: string }> = []

function setupWorkspace() {
  const dir = mkdtempSync(join(tmpdir(), 'am-svc-test-'))
  const db = new AppDatabase(join(dir, 'db', 'akun-muse.sqlite'))
  db.open()
  cleanups.push({ close: () => db.close(false), dir })
  return { dir, db }
}

afterEach(() => {
  while (cleanups.length) {
    const c = cleanups.pop()!
    c.close?.()
    rmSync(c.dir, { recursive: true, force: true })
  }
})

describe('T13 — Media atomic import, collision-free rename & SHA-256 dedup', () => {
  test('tidak menimpa file berbeda bernama sama & memakai ulang hash sama per profil', async () => {
    const { dir, db } = setupWorkspace()
    const p1 = db.createProfileTransactional({ alias: 'A', avatarColor: '#0064E0', icon: 'initials' })
    const media = new MediaManager(db, join(dir, 'media'))

    const srcA = join(dir, 'video.mp4')
    writeFileSync(srcA, 'konten-pertama')
    const first = await media.importLocalFile(srcA, p1.id, { freeSpaceOverrideBytes: 50_000_000_000 })
    expect(first.reused).toBe(false)

    // Konten identik di profil sama -> reuse
    const reuse = await media.importLocalFile(srcA, p1.id, { freeSpaceOverrideBytes: 50_000_000_000 })
    expect(reuse.reused).toBe(true)
    expect(reuse.item.id).toBe(first.item.id)

    // Nama sama tetapi konten berbeda -> rename (2), tidak menimpa
    writeFileSync(srcA, 'konten-kedua-berbeda')
    const second = await media.importLocalFile(srcA, p1.id, { freeSpaceOverrideBytes: 50_000_000_000 })
    expect(second.reused).toBe(false)
    expect(second.item.relativePath).toContain('(2)')

    // Tolak otomatis saat ruang < 15 GB
    await expect(
      media.importLocalFile(srcA, p1.id, { freeSpaceOverrideBytes: 10_000_000_000 })
    ).rejects.toThrow(/15 GB/)
  })
})

describe('T17 — NT-01 & NT-02 deduplikasi notifikasi lintas restart', () => {
  test('satu peristiwa menghasilkan maksimal 1 notifikasi per kanal', () => {
    const { db } = setupWorkspace()
    const p1 = db.createProfileTransactional({ alias: 'A', avatarColor: '#0064E0', icon: 'initials' })
    const winNotifs: string[] = []
    const mgr = new NotificationManager({
      db,
      isWindowsNotifEnabled: () => true,
      showSystemNotification: ({ title }) => winNotifs.push(title),
      onNavigate: () => undefined,
      onActivityAdded: () => undefined
    })

    const req = {
      profileId: p1.id,
      eventType: 'video_done' as const,
      dedupKey: 'job_done:j1',
      windowsTitle: 'Pekerjaan selesai',
      windowsBody: 'Satu pekerjaan video selesai.',
      inAppDetail: 'Detail rahasia lokal',
      actionLabel: 'Lihat hasil',
      actionTarget: { screen: 'activity' as const }
    }
    const r1 = mgr.notify(req)
    const r2 = mgr.notify(req)
    expect(r1).toEqual({ inAppSent: true, windowsSent: true })
    expect(r2).toEqual({ inAppSent: false, windowsSent: false })
    expect(winNotifs).toHaveLength(1)
  })
})

describe('T21 — PV-01..03 log tersaring & enkripsi AES-256-GCM', () => {
  test('logger menyamarkan ID & tidak memuat teks sensitif', async () => {
    const { dir } = setupWorkspace()
    const logger = new SanitizedLogger(join(dir, 'logs'))
    await logger.log('job.started', { durationMs: 120, profileId: 'secret-profile-uuid' })
    const preview = await logger.preview()
    expect(preview.lines).toHaveLength(1)
    expect(preview.lines[0]).not.toContain('secret-profile-uuid')

    const encrypted = encryptPortablePayload(JSON.stringify({ secret: 'draf-penting' }), 'sandi-kuat-123')
    expect(encrypted).not.toContain('draf-penting')
    const decrypted = JSON.parse(decryptPortablePayload(encrypted, 'sandi-kuat-123')) as { secret: string }
    expect(decrypted.secret).toBe('draf-penting')
    expect(() => decryptPortablePayload(encrypted, 'sandi-salah')).toThrow()
  })
})

describe('T22 — MG-01 migrasi idempoten 8 profil tanpa mengubah sumber', () => {
  test('impor 8 profil dua kali tetap menghasilkan 8 profil & sumber utuh', async () => {
    const { dir, db } = setupWorkspace()
    const legacyDir = join(dir, 'legacy')
    const legacyFile = join(legacyDir, 'workspace-data.json')
    const backups = new BackupManager(db, join(dir, 'backups'))
    const migration = new MigrationManager(db, backups, legacyDir)

    const sourcePayload = {
      schemaVersion: 1,
      folders: [{ id: 'f1', name: 'Utama' }],
      profiles: Array.from({ length: 8 }, (_, i) => ({
        id: `legacy-${i + 1}`,
        folderId: i < 4 ? 'f1' : null,
        name: `Akun ${i + 1}`,
        avatarColor: '#0064E0'
      }))
    }
    const { mkdirSync } = await import('node:fs')
    mkdirSync(legacyDir, { recursive: true })
    const originalText = JSON.stringify(sourcePayload, null, 2)
    writeFileSync(legacyFile, originalText, 'utf8')

    const p1 = await migration.inspect()
    expect(p1.supported).toBe(true)
    expect(p1.entries).toHaveLength(8)

    const ids = p1.entries.map((e) => e.legacyId)
    const r1 = await migration.execute(p1.sourcePath, ids)
    expect(r1.importedCount).toBe(8)
    expect(db.listProfiles()).toHaveLength(8)

    const r2 = await migration.execute(p1.sourcePath, ids)
    expect(r2.importedCount).toBe(0)
    expect(r2.skippedCount).toBe(8)
    expect(db.listProfiles()).toHaveLength(8)

    // Sumber asli tidak berubah sama sekali
    expect(readFileSync(legacyFile, 'utf8')).toBe(originalText)
  })

  test('autoImportLegacyOnFirstLaunch mengimpor otomatis sekali tanpa mengimpor ulang setelah dihapus', async () => {
    const { dir, db } = setupWorkspace()
    const legacyDir = join(dir, 'legacy-auto')
    const legacyFile = join(legacyDir, 'workspace-data.json')
    const backups = new BackupManager(db, join(dir, 'backups'))
    const migration = new MigrationManager(db, backups, legacyDir)

    const { mkdirSync } = await import('node:fs')
    mkdirSync(legacyDir, { recursive: true })
    const originalText = JSON.stringify(
      {
        schemaVersion: 1,
        folders: [],
        profiles: [
          { id: 'old-1', folderId: null, name: 'Akun Lama A', avatarColor: '#0064E0' },
          { id: 'old-2', folderId: null, name: 'Akun Lama B', avatarColor: '#16A34A' }
        ]
      },
      null,
      2
    )
    writeFileSync(legacyFile, originalText, 'utf8')

    const first = await migration.autoImportLegacyOnFirstLaunch()
    expect(first?.importedCount).toBe(2)
    expect(db.listProfiles()).toHaveLength(2)
    expect(db.listProfiles().every((p) => p.authState === 'login_required')).toBe(true)
    expect(db.getMeta('legacy_v1_auto_migrated')).toBe('1')
    expect(readFileSync(legacyFile, 'utf8')).toBe(originalText)

    // Hapus profil yang sudah diimpor lalu simulasikan peluncuran ulang
    for (const p of db.listProfiles()) {
      db.deleteProfileTransactional(p.id, { deleteMedia: false, deleteHistory: true })
    }
    expect(db.listProfiles()).toHaveLength(0)

    const second = await migration.autoImportLegacyOnFirstLaunch()
    expect(second).toBeNull()
    expect(db.listProfiles()).toHaveLength(0)
  })
})

describe('T28 — CT-01 prioritas kelanjutan percakapan & materi hilang', () => {
  test('menyusun prioritas 1->2->3 dan melaporkan materi yang tertinggal', () => {
    const preview = buildContextContinuationPreview({
      sourceProfileId: 'p1',
      targetProfileId: 'p2',
      draft: {
        id: 'd1',
        profileId: 'p1',
        title: 'Promo',
        content: 'Draf panjang '.repeat(30),
        attachmentMediaIds: [],
        sourceContextInfo: null,
        version: 1,
        updatedAtUtc: 0
      },
      extraText: 'Rasio 9:16, durasi 15 detik',
      requiredMedia: [
        {
          id: 'm-missing',
          profileId: 'p1',
          detachedFromAlias: null,
          jobId: null,
          relativePath: 'p1/hilang.png',
          originalName: 'hilang.png',
          mimeType: null,
          sizeBytes: 100,
          sha256: 'x',
          downloadState: 'saved_local',
          existsOnDisk: false,
          createdAtUtc: 0
        }
      ],
      optionalMedia: [],
      maxChars: 260
    })

    expect(preview.items[0].priority).toBe(1)
    expect(preview.items[0].included).toBe(true)
    expect(preview.omittedItems.some((o) => o.label.includes('hilang.png'))).toBe(true)
    expect(preview.omittedItems.some((o) => o.kind === 'recent_turn')).toBe(true)
  })
})

describe('T29 — BK-02 rotasi 7 cadangan valid & BK-03 restorasi selektif', () => {
  test('8 cadangan otomatis valid menyisakan 7 terbaru', async () => {
    const { dir, db } = setupWorkspace()
    db.createProfileTransactional({ alias: 'Original', avatarColor: '#0064E0', icon: 'initials' })
    let t = 1_700_000_000_000
    const backups = new BackupManager(db, join(dir, 'backups'), () => (t += 10_000))

    for (let i = 0; i < 8; i++) {
      await backups.createBackup({ kind: 'auto' })
    }
    const autoList = db.listBackups().filter((b) => b.kind === 'auto')
    expect(autoList).toHaveLength(7)

    // Restorasi selektif setelah profil berubah
    const latestBackup = autoList[0]
    const pId = db.listProfiles()[0].id
    db.updateProfile(pId, { alias: 'Diubah' })
    const res = await backups.restoreFromBackup(latestBackup.id, { profiles: true, stats: false, drafts: false, settings: false })
    expect(res.ok).toBe(true)
    expect(db.listProfiles()[0].alias).toBe('Original')
  })

  test('maybeRunScheduledAutoBackup melewati backup kosong 0 profil dan resolveActivitiesByType menutup alert', async () => {
    const { dir, db } = setupWorkspace()
    const backups = new BackupManager(db, join(dir, 'backups'), () => 1_800_000_000_000)

    const skipped = await backups.maybeRunScheduledAutoBackup()
    expect(skipped).toBeNull()
    expect(db.getMeta('last_auto_backup_at')).toBeNull()

    const p1 = db.createProfileTransactional({ alias: 'Satu', avatarColor: '#0064E0', icon: 'initials' })
    const created = await backups.maybeRunScheduledAutoBackup()
    expect(created).not.toBeNull()
    expect(db.getMeta('last_auto_backup_at')).toBe('1800000000000')

    db.addActivity({
      profileId: null,
      eventType: 'disk_low',
      dedupKey: 'disk:1',
      title: 'Disk rendah',
      detail: 'Test',
      actionLabel: null,
      actionTarget: null,
      isOpen: true
    })
    db.addActivity({
      profileId: p1.id,
      eventType: 'login_required',
      dedupKey: 'login:p1',
      title: 'Login ulang',
      detail: 'Test',
      actionLabel: null,
      actionTarget: null,
      isOpen: true
    })

    db.resolveActivitiesByType('disk_low')
    expect(db.listActivities().find((a) => a.eventType === 'disk_low')?.isOpen).toBe(false)
    expect(db.listActivities().find((a) => a.eventType === 'login_required')?.isOpen).toBe(true)

    db.resolveActivitiesByType('login_required', p1.id)
    expect(db.listActivities().find((a) => a.eventType === 'login_required')?.isOpen).toBe(false)
  })
})
