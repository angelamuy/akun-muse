import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, describe, expect, test } from 'vitest'
import { AppDatabase } from '../src/main/db/database'

const tempDirs: string[] = []

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'akun-muse-v3-db-'))
  tempDirs.push(dir)
  return dir
}

afterEach(() => {
  for (const d of tempDirs.splice(0)) rmSync(d, { recursive: true, force: true })
})

describe('Migrasi non-destruktif SQLite v1 -> v2 (preservasi Muse 1 & Muse 2)', () => {
  test('mempertahankan profil terautentikasi dari DB skema v1 dan membuat proyek starter', () => {
    const dir = makeTempDir()
    const dbPath = join(dir, 'akun-muse.sqlite')

    // Simulasikan database v1 eksisting dengan 2 akun terautentikasi
    const legacy = new DatabaseSync(dbPath)
    legacy.exec(`
      CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      INSERT INTO meta (key, value) VALUES ('schema_version', '1');
      CREATE TABLE settings (id INTEGER PRIMARY KEY CHECK (id = 1), json TEXT NOT NULL);
      INSERT INTO settings (id, json) VALUES (1, '{"theme":"system","language":"id"}');
      CREATE TABLE profiles (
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
      INSERT INTO profiles VALUES ('p1', 'Muse 1', '#0064E0', 'initials', 0, 'https://muse.ai/', 1, 'authenticated', 100, 1, 200, 100, 200, NULL);
      INSERT INTO profiles VALUES ('p2', 'Muse 2', '#4F46E5', 'initials', 1, 'https://muse.ai/', 1, 'authenticated', 100, 1, 250, 100, 250, NULL);
      CREATE TABLE media (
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
    `)
    legacy.close()

    const db = new AppDatabase(dbPath)
    expect(db.open().corrupted).toBe(false)
    expect(db.getMeta('schema_version')).toBe('2')

    const profiles = db.listProfiles()
    expect(profiles).toHaveLength(2)
    expect(profiles.map((p) => p.alias)).toEqual(['Muse 1', 'Muse 2'])
    expect(profiles.every((p) => p.authState === 'authenticated')).toBe(true)
    expect(profiles[0].cooldownUntilUtc).toBeNull()

    // Proyek & shot starter tersedia
    const projects = db.listProjects()
    expect(projects.length).toBeGreaterThanOrEqual(1)
    expect(db.listShots(projects[0].id).length).toBeGreaterThanOrEqual(2)
    db.close()
  })
})

describe('CRUD Studio, Cooldown, Auto-Link Video & Batas 20 Akun', () => {
  test('batas 20 profil, alias unik case-insensitive, reorder shot, dan tautan video output', () => {
    const dir = makeTempDir()
    const db = new AppDatabase(join(dir, 'studio.sqlite'))
    expect(db.open().corrupted).toBe(false)

    const p1 = db.createProfileTransactional({ alias: 'Studio A', avatarColor: '#4F46E5', icon: 'initials' })
    expect(() =>
      db.createProfileTransactional({ alias: 'studio a', avatarColor: '#0064E0', icon: 'initials' })
    ).toThrow()

    const until = Date.now() + 3 * 3600_000
    const cooled = db.setProfileCooldown(p1.id, until, 'Limit 3 jam')
    expect(cooled.cooldownUntilUtc).toBe(until)
    expect(cooled.cooldownNote).toBe('Limit 3 jam')

    for (let i = 2; i <= 20; i++) {
      db.createProfileTransactional({ alias: `Akun ${i}`, avatarColor: '#0064E0', icon: 'initials' })
    }
    expect(() =>
      db.createProfileTransactional({ alias: 'Akun 21', avatarColor: '#0064E0', icon: 'initials' })
    ).toThrow()

    const proj = db.createProject({ name: 'Iklan Kopi' })
    const s1 = db.createShot({ projectId: proj.id, title: 'Shot 1' })
    const s2 = db.createShot({ projectId: proj.id, title: 'Shot 2' })
    db.reorderShot(s2.id, 'up')
    expect(db.listShots(proj.id).map((s) => s.id)).toEqual([s2.id, s1.id])

    const dup = db.duplicateShot(s1.id)
    expect(dup.title).toContain('Salinan')

    const vid = db.insertMedia({
      profileId: p1.id,
      shotId: null,
      assetKind: 'output',
      mediaKind: 'video',
      detachedFromAlias: null,
      relativePath: 'outputs/kopi.mp4',
      originalName: 'kopi.mp4',
      mimeType: 'video/mp4',
      sizeBytes: 1024,
      sha256: 'abc123',
      downloadState: 'saved_local'
    })
    db.linkOutputMediaToShot(vid.id, s1.id)
    const reloaded = db.getShot(s1.id)!
    expect(reloaded.outputMediaId).toBe(vid.id)
    expect(reloaded.status).toBe('done')
    db.close()
  })
})
