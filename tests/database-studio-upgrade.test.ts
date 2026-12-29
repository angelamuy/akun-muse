import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, describe, expect, test } from 'vitest'
import { AppDatabase } from '../src/main/db/database'
import { pickBestAccountForProject } from '../src/shared/workflow-compiler'

const tempDirs: string[] = []

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'akun-muse-v32-db-'))
  tempDirs.push(dir)
  return dir
}

afterEach(() => {
  for (const d of tempDirs.splice(0)) rmSync(d, { recursive: true, force: true })
})

describe('Kompatibilitas mundur SQLite v1/v3.1 -> v3.2 (preservasi Muse 1 & Muse 2)', () => {
  test('mempertahankan profil terautentikasi dari DB lama & membuat proyek starter v3.2', () => {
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
    expect(projects[0].title).toBe('Proyek Video Pertama')
    expect(projects[0].promptText).toBe('')
    expect(projects[0].references).toEqual([])

    db.setProfileCooldown('p1', Date.now() + 60_000, 'Limit')
    const picked = pickBestAccountForProject(db.listProfiles(), {}, null)
    expect(picked?.id).toBe('p2')
    db.close()
  })

  test('membaca baris proyek v3.1 dengan format referensi lama { mediaId, role, note, applyToAllScenes }', () => {
    const dir = makeTempDir()
    const dbPath = join(dir, 'v31.sqlite')

    const db = new AppDatabase(dbPath)
    expect(db.open().corrupted).toBe(false)
    db.close()

    const raw = new DatabaseSync(dbPath)
    raw.prepare(
      `INSERT INTO workflow_projects (
        id, title, story_summary, template_id, aspect_ratio, audio_mode,
        visual_style_json, scenes_json, references_json, custom_handoff_prompt,
        current_step, last_package_id, assigned_profile_id, output_media_id, status,
        created_at_utc, updated_at_utc
      ) VALUES (
        'proj-v31', 'Proyek Lama v3.1', 'Prompt lama dari story_summary', 'tpl1', '16:9', 'synced_foley',
        '{}', '[]', ?, NULL, 3, NULL, NULL, NULL, 'editing', 1000, 2000
      )`
    ).run(JSON.stringify([{ mediaId: 'm1', role: 'product', note: 'Botol kaca', applyToAllScenes: true }]))
    raw.close()

    const reopened = new AppDatabase(dbPath)
    expect(reopened.open().corrupted).toBe(false)
    const proj = reopened.getWorkflowProject('proj-v31')!
    expect(proj.promptText).toBe('Prompt lama dari story_summary')
    expect(proj.references).toEqual([{ mediaId: 'm1', note: 'Botol kaca' }])
    reopened.close()
  })
})

describe('CRUD Proyek & Auto-Link Video Output', () => {
  test('duplikasi proyek, tautan output video, dan batas alias unik', () => {
    const dir = makeTempDir()
    const db = new AppDatabase(join(dir, 'workflow.sqlite'))
    expect(db.open().corrupted).toBe(false)

    const p1 = db.createProfileTransactional({ alias: 'Utama', avatarColor: '#4F46E5', icon: 'initials' })
    expect(() => db.createProfileTransactional({ alias: 'utama', avatarColor: '#0064E0', icon: 'initials' })).toThrow()

    const orig = db.listWorkflowProjects()[0]
    db.updateWorkflowProject(orig.id, {
      promptText: 'Prompt contoh 15 detik',
      references: [{ mediaId: 'm-ref-1', note: 'Produk utama' }]
    })

    const dup = db.duplicateWorkflowProject(orig.id)
    expect(dup.title).toContain('Salinan')
    expect(dup.promptText).toBe('Prompt contoh 15 detik')
    expect(dup.references).toEqual([{ mediaId: 'm-ref-1', note: 'Produk utama' }])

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
