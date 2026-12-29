import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, test } from 'vitest'
import { AppDatabase } from '../src/main/db/database'

const dbs: Array<{ db: AppDatabase; dir: string }> = []

function makeDb(): AppDatabase {
  const dir = mkdtempSync(join(tmpdir(), 'am-db-test-'))
  const db = new AppDatabase(join(dir, 'akun-muse.sqlite'))
  db.open()
  dbs.push({ db, dir })
  return db
}

afterEach(() => {
  while (dbs.length) {
    const item = dbs.pop()!
    item.db.close(false)
    rmSync(item.dir, { recursive: true, force: true })
  }
})

describe('T01 — Batas 20 profil, keunikan alias, rename stabil', () => {
  test('menolak profil ke-21, alias kosong, >50 karakter, dan duplikat beda kapital', () => {
    const db = makeDb()
    for (let i = 1; i <= 19; i++) {
      db.createProfileTransactional({ alias: `Profil ${i}`, avatarColor: '#0064E0', icon: 'initials' })
    }
    // Dua percobaan penambahan saat 19 profil -> hanya 1 berhasil
    const p20 = db.createProfileTransactional({ alias: 'Profil 20', avatarColor: '#0064E0', icon: 'initials' })
    expect(p20.alias).toBe('Profil 20')
    expect(() =>
      db.createProfileTransactional({ alias: 'Profil 21', avatarColor: '#0064E0', icon: 'initials' })
    ).toThrow(/20/)

    expect(() => db.updateProfile(p20.id, { alias: '   ' })).toThrow()
    expect(() => db.updateProfile(p20.id, { alias: 'x'.repeat(51) })).toThrow()
    expect(() => db.updateProfile(p20.id, { alias: 'profil 1' })).toThrow(/sudah digunakan/)

    const renamed = db.updateProfile(p20.id, { alias: 'Studio Baru' })
    expect(renamed.id).toBe(p20.id)
    expect(renamed.alias).toBe('Studio Baru')
  })
})

describe('T03 — Media terlepas saat hapus profil & tidak tertaut ke alias baru', () => {
  test('pertahankan media tanpa menautkan otomatis ke profil baru bernama sama', () => {
    const db = makeDb()
    const p1 = db.createProfileTransactional({ alias: 'Alpha', avatarColor: '#0064E0', icon: 'initials' })
    db.insertMedia({
      id: 'm1',
      profileId: p1.id,
      detachedFromAlias: null,
      jobId: null,
      relativePath: 'alpha/video.mp4',
      originalName: 'video.mp4',
      mimeType: 'video/mp4',
      sizeBytes: 1024,
      sha256: 'abc123',
      downloadState: 'saved_local',
      createdAtUtc: Date.now()
    })

    db.deleteProfileTransactional(p1.id, { deleteMedia: false, deleteHistory: false })
    const mediaAfterDelete = db.listMedia()
    expect(mediaAfterDelete).toHaveLength(1)
    expect(mediaAfterDelete[0].profileId).toBeNull()
    expect(mediaAfterDelete[0].detachedFromAlias).toBe('Alpha')

    const p2 = db.createProfileTransactional({ alias: 'Alpha', avatarColor: '#10B981', icon: 'initials' })
    expect(p2.id).not.toBe(p1.id)
    expect(db.listMedia()[0].profileId).toBeNull()
  })
})

describe('T10, T11, T18 — Satu giliran video, VD-04 ambigu, dan pemulihan crash', () => {
  test('mengunci satu giliran video dan menolak klik ganda attemptId', () => {
    const db = makeDb()
    const p1 = db.createProfileTransactional({ alias: 'A', avatarColor: '#0064E0', icon: 'initials' })
    const p2 = db.createProfileTransactional({ alias: 'B', avatarColor: '#8B5CF6', icon: 'initials' })

    const first = db.startManagedJobTransactional({
      attemptId: 'att-1',
      profileId: p1.id,
      title: 'Video 1',
      promptSummary: 'test',
      needsPage: true,
      serverIndependent: false
    })
    expect(first.ok).toBe(true)

    const dup = db.startManagedJobTransactional({
      attemptId: 'att-1',
      profileId: p1.id,
      title: 'Video 1',
      promptSummary: 'test',
      needsPage: true,
      serverIndependent: false
    })
    expect(dup.ok).toBe(false)

    const second = db.startManagedJobTransactional({
      attemptId: 'att-2',
      profileId: p2.id,
      title: 'Video 2',
      promptSummary: 'test',
      needsPage: true,
      serverIndependent: false
    })
    expect(second.ok).toBe(false)
    expect(second.blockedBy?.id).toBe(first.job?.id)
  })

  test('startup recovery mengubah sending menjadi uncertain; VD-04 melepas giliran lokal', () => {
    const db = makeDb()
    const p1 = db.createProfileTransactional({ alias: 'A', avatarColor: '#0064E0', icon: 'initials' })
    const started = db.startManagedJobTransactional({
      attemptId: 'att-crash',
      profileId: p1.id,
      title: 'Video Crash',
      promptSummary: 'prompt',
      needsPage: true,
      serverIndependent: false
    })
    expect(started.ok).toBe(true)

    const recovered = db.recoverPendingSendingJobsOnStartup()
    expect(recovered).toBe(1)
    expect(db.listJobs()[0].status).toBe('uncertain')

    // Giliran masih terkunci sampai keputusan VD-04
    expect(db.getActiveTurnJob()?.id).toBe(started.job!.id)

    db.closeAmbiguousJobLocally(started.job!.id)
    expect(db.listJobs()[0].status).toBe('closed_locally')
    expect(db.getActiveTurnJob()).toBeNull()

    // Percobaan baru ditautkan dengan duplicateWarning
    const next = db.startManagedJobTransactional(
      { attemptId: 'att-new', profileId: p1.id, title: 'Video 2', promptSummary: '', needsPage: true, serverIndependent: false },
      { supersedesJobId: started.job!.id }
    )
    expect(next.ok).toBe(true)
    expect(next.job?.duplicateWarning).toBe(true)
    expect(next.job?.supersedesJobId).toBe(started.job!.id)
  })
})

describe('T19 — Retensi 90 hari & rollup bulanan idempoten', () => {
  test('menggulung ringkasan bulanan sebelum memangkas detail lama tanpa menggandakan angka', () => {
    const db = makeDb()
    const p1 = db.createProfileTransactional({ alias: 'A', avatarColor: '#0064E0', icon: 'initials' })
    const oldTs = Date.UTC(2026, 0, 15, 5, 0)
    const nowTs = oldTs + 120 * 24 * 60 * 60_000

    db.recordQuotaObservationTransactional(
      { profileId: p1.id, quotaType: 'general', status: 'available', remainingPct: 80, source: 'official' },
      { observedAtUtc: oldTs }
    )
    db.recordQuotaObservationTransactional(
      { profileId: p1.id, quotaType: 'general', status: 'limit', remainingPct: 0, source: 'official' },
      { observedAtUtc: oldTs + 3600_000 }
    )

    db.runRetentionAndRollup(nowTs)
    const firstSummary = db.getMonthlySummaries()
    expect(firstSummary).toHaveLength(1)
    expect(firstSummary[0].limitCount).toBe(1)

    // Jalankan kedua kali -> tetap idempoten
    db.runRetentionAndRollup(nowTs)
    const secondSummary = db.getMonthlySummaries()
    expect(secondSummary).toHaveLength(1)
    expect(secondSummary[0].limitCount).toBe(1)

    // Status terakhir tetap dipertahankan
    expect(db.listObservations(p1.id).length).toBeGreaterThanOrEqual(1)
  })
})
