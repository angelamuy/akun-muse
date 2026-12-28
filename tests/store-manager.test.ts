import { existsSync, mkdtempSync } from 'node:fs'
import { readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, test } from 'vitest'
import { StoreManager } from '../src/main/store-manager'
import { createDefaultWorkspace, parseWorkspace, updateProfilePatchSchema } from '../src/shared/schemas'

const dirs: string[] = []

async function makeDir(): Promise<string> {
  const dir = mkdtempSync(join(tmpdir(), 'akun-muse-store-'))
  dirs.push(dir)
  return dir
}

afterEach(async () => {
  while (dirs.length) {
    const d = dirs.pop()
    if (d) await rm(d, { recursive: true, force: true })
  }
})

describe('StoreManager — atomic write', () => {
  test('load() membuat file JSON valid saat belum ada', async () => {
    const dir = await makeDir()
    const sm = new StoreManager({ dir })
    const res = await sm.load()
    expect(res.recovered).toBe(false)
    expect(existsSync(join(dir, 'workspace-data.json'))).toBe(true)
    expect(res.data.schemaVersion).toBe(1)

    const raw = JSON.parse(await readFile(join(dir, 'workspace-data.json'), 'utf8')) as unknown
    expect(parseWorkspace(raw)).toEqual(createDefaultWorkspace())
  })

  test('setData menulis ulang file dengan validasi Zod', async () => {
    const dir = await makeDir()
    const sm = new StoreManager({ dir })
    await sm.load()
    await sm.update((d) => {
      d.settings.defaultHibernateMinutes = 45
      d.settings.maxActiveViews = 7
    })
    const raw = JSON.parse(await readFile(join(dir, 'workspace-data.json'), 'utf8')) as ReturnType<typeof parseWorkspace>
    expect(raw.settings.defaultHibernateMinutes).toBe(45)
    expect(raw.settings.maxActiveViews).toBe(7)
  })

  test('setData menolak data tidak valid (Zod)', async () => {
    const dir = await makeDir()
    const sm = new StoreManager({ dir })
    await sm.load()
    await expect(
      sm.setData({
        ...createDefaultWorkspace(),
        schemaVersion: 2 as unknown as 1
      })
    ).rejects.toThrow()
  })

  test('flush() menyelesaikan seluruh penulisan tertunda', async () => {
    const dir = await makeDir()
    const sm = new StoreManager({ dir })
    await sm.load()
    await Promise.all([
      sm.update((d) => {
        d.settings.theme = 'dark'
      }),
      sm.update((d) => {
        d.settings.sidebarCompact = true
      }),
      sm.flush()
    ])
    const raw = JSON.parse(await readFile(join(dir, 'workspace-data.json'), 'utf8')) as ReturnType<typeof parseWorkspace>
    expect(raw.settings.theme).toBe('dark')
    expect(raw.settings.sidebarCompact).toBe(true)
  })
})

describe('StoreManager — recovery file korup', () => {
  test('JSON rusak → backup korup dibuat & data awal baru', async () => {
    const dir = await makeDir()
    await writeFile(join(dir, 'workspace-data.json'), '{ "schemaVersion": 1, "ini": "korup!!!"', 'utf8')
    const sm = new StoreManager({ dir, now: () => 1_700_000_000_000 })
    const res = await sm.load()
    expect(res.recovered).toBe(true)
    expect(res.corruptBackupPath).toBe(join(dir, 'workspace-data.corrupt.1700000000000.json'))
    expect(existsSync(join(dir, 'workspace-data.corrupt.1700000000000.json'))).toBe(true)
    expect(res.data).toEqual(createDefaultWorkspace())
    expect(existsSync(join(dir, 'workspace-data.json'))).toBe(true)

    // File baru harus valid.
    const raw = JSON.parse(await readFile(join(dir, 'workspace-data.json'), 'utf8')) as unknown
    expect(parseWorkspace(raw)).toEqual(createDefaultWorkspace())
  })

  test('sisa .tmp valid dipulihkan saat file utama hilang', async () => {
    const dir = await makeDir()
    const draft = createDefaultWorkspace()
    draft.settings.sidebarCompact = true
    await writeFile(join(dir, 'workspace-data.json.tmp'), JSON.stringify(draft), 'utf8')
    const sm = new StoreManager({ dir })
    const res = await sm.load()
    expect(res.recovered).toBe(false)
    expect(res.data.settings.sidebarCompact).toBe(true)
    expect(existsSync(join(dir, 'workspace-data.json'))).toBe(true)
  })

  test('.tmp rusak diabaikan → data awal', async () => {
    const dir = await makeDir()
    await writeFile(join(dir, 'workspace-data.json.tmp'), 'bukan json', 'utf8')
    const sm = new StoreManager({ dir })
    const res = await sm.load()
    expect(res.data).toEqual(createDefaultWorkspace())
  })
})

describe('schemas — normalisasi & strict patch', () => {
  test('parseWorkspace membersihkan folderId dan lastActiveProfileId yatim', () => {
    const base = createDefaultWorkspace()
    const raw = {
      ...base,
      lastActiveProfileId: 'missing-profile',
      folders: [],
      profiles: [
        {
          id: 'p1',
          folderId: 'missing-folder',
          name: 'Nano',
          avatarText: 'NA',
          avatarColor: '#6366F1',
          lastUrl: 'https://muse.ai',
          zoomFactor: 1,
          isPinned: false,
          sortOrder: 0,
          lastOpenedAt: null,
          createdAt: 1,
          updatedAt: 1
        }
      ]
    }
    const parsed = parseWorkspace(raw)
    expect(parsed.lastActiveProfileId).toBeNull()
    expect(parsed.profiles[0].folderId).toBeNull()
  })

  test('updateProfilePatchSchema menolak field tak dikenal (.strict())', () => {
    expect(updateProfilePatchSchema.safeParse({ name: 'Baru' }).success).toBe(true)
    expect(updateProfilePatchSchema.safeParse({ name: 'Baru', extraField: true }).success).toBe(false)
  })
})
