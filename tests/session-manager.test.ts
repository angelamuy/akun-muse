import { mkdtempSync, mkdirSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, test } from 'vitest'
import { buildCleanUserAgent, SessionManager } from '../src/main/session-manager'

const tempDirs: string[] = []

function makePartitionsDir(): string {
  const base = mkdtempSync(join(tmpdir(), 'akun-muse-sessions-'))
  tempDirs.push(base)
  const partitionsDir = join(base, 'Partitions')
  mkdirSync(partitionsDir, { recursive: true })
  return partitionsDir
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe('buildCleanUserAgent', () => {
  test('menghapus token Electron dan nama aplikasi', () => {
    const raw =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) AkunMuse/1.0.0 Chrome/140.0.0.0 Electron/45.8.2 Safari/537.36'
    expect(buildCleanUserAgent(raw)).toBe(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'
    )
  })
})

describe('SessionManager.purgeStalePartitions', () => {
  test('hapus partisi yatim dan sisa .deleting-*, pertahankan profil aktif', async () => {
    const partitionsDir = makePartitionsDir()
    const mgr = new SessionManager({ partitionsDir })
    const keep = '11111111-1111-1111-1111-111111111111'
    const stale = '22222222-2222-2222-2222-222222222222'
    const trash = 'profile_33333333-3333-3333-3333-333333333333.deleting-1700000000000'

    for (const name of [`profile_${keep}`, `profile_${stale}`, trash]) {
      mkdirSync(join(partitionsDir, name, 'Cache'), { recursive: true })
    }
    mkdirSync(join(partitionsDir, 'lainnya'), { recursive: true })

    await mgr.purgeStalePartitions([keep])

    expect(existsSync(join(partitionsDir, `profile_${keep}`))).toBe(true)
    expect(existsSync(join(partitionsDir, `profile_${stale}`))).toBe(false)
    expect(existsSync(join(partitionsDir, trash))).toBe(false)
    // Direktori yang bukan partisi profil tidak disentuh.
    expect(existsSync(join(partitionsDir, 'lainnya'))).toBe(true)
  })

  test('tidak error bila folder Partitions belum ada', async () => {
    const base = mkdtempSync(join(tmpdir(), 'akun-muse-sessions-'))
    tempDirs.push(base)
    const mgr = new SessionManager({ partitionsDir: join(base, 'Partitions') })
    await expect(mgr.purgeStalePartitions([])).resolves.toBeUndefined()
  })
})
