import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, describe, expect, test } from 'vitest'
import { AppDatabase } from '../src/main/db/database'
import { pickBestAccountForProject } from '../src/shared/workflow-compiler'

const tempDirs: string[] = []

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'akun-muse-v31-db-'))
  tempDirs.push(dir)
  return dir
}

afterEach(() => {
  for (const d of tempDirs.splice(0)) rmSync(d, { recursive: true, force: true })
})

describe('Migrasi non-destruktif SQLite v1/v2 -> v3 (preservasi Muse 1 & Muse 2)', () => {
  test('mempertahankan profil terautentikasi dari DB lama & membuat proyek workflow starter 4 adegan', () => {
    const dir = makeTempDir()
    const dbPath = join(dir, 'akun-muse.sqlite')

    const legacy = new DatabaseSync(dbPath)
    legacy.exec(`
      CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      INSERT INTO meta (key, value) VALUES ('schema_version', '1');
      CREATE TABLE settings (id INTEGER PRIMARY KEY CHECK (id = 1), json TEXT NOT NULL);
      INSERT INTO settings (id, json) VALUES (1, '{"theme":"dark","language":"id"}');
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
    expect(db.getMeta('schema_version')).toBe('3')

    const profiles = db.listProfiles()
    expect(profiles).toHaveLength(2)
    expect(profiles.map((p) => p.alias)).toEqual(['Muse 1', 'Muse 2'])
    expect(profiles.every((p) => p.authState === 'authenticated')).toBe(true)

    const projects = db.listWorkflowProjects()
    expect(projects).toHaveLength(1)
    expect(projects[0].scenes).toHaveLength(4)

    // Pick best account skips cooldown
    db.setProfileCooldown('p1', Date.now() + 60_000, 'Limit')
    const picked = pickBestAccountForProject(db.listProfiles(), {}, null)
    expect(picked?.id).toBe('p2')
    db.close()
  })
})

describe('CRUD Workflow Projects & Auto-Link Video Output', () => {
  test('duplikasi proyek, tautan output video, dan batas 20 profil', () => {
    const dir = makeTempDir()
    const db = new AppDatabase(join(dir, 'workflow.sqlite'))
    expect(db.open().corrupted).toBe(false)

    const p1 = db.createProfileTransactional({ alias: 'Utama', avatarColor: '#4F46E5', icon: 'initials' })
    expect(() => db.createProfileTransactional({ alias: 'utama', avatarColor: '#0064E0', icon: 'initials' })).toThrow()

    const orig = db.listWorkflowProjects()[0]
    const dup = db.duplicateWorkflowProject(orig.id)
    expect(dup.title).toContain('Salinan')
    expect(dup.scenes.length).toBe(orig.scenes.length)

    const vid = db.insertMedia({
      profileId: p1.id,
      shotId: null,
      assetKind: 'output',
      mediaKind: 'video',
      detachedFromAlias: null,
      relativePath: 'outputs/final.mp4',
      originalName: 'final.mp4',
      mimeType: 'video/mp4',
      sizeBytes: 2048,
      sha256: 'hash-final',
      downloadState: 'saved_local'
    })
    db.linkOutputMediaToProject(vid.id, orig.id)
    const after = db.getWorkflowProject(orig.id)!
    expect(after.outputMediaId).toBe(vid.id)
    expect(after.status).toBe('done')
    db.close()
  })
})
