import { mkdtempSync, mkdirSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, test } from 'vitest'
import { buildCleanUserAgent, hasAuthenticatedSessionCookie, SessionManager } from '../src/main/session-manager'
import { isMuseLoginUrl } from '../src/main/view-manager'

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

describe('buildCleanUserAgent (Chrome Reduced UA)', () => {
  test('menghapus token Electron, nama app, dan membekukan 3 segmen versi ke 0.0.0', () => {
    const raw =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) AkunMuse/2.0.0 Chrome/156.0.8078.159 Electron/45.8.2 Safari/537.36'
    expect(buildCleanUserAgent(raw)).toBe(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36'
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
    expect(existsSync(join(partitionsDir, 'lainnya'))).toBe(true)
  })
})

describe('hasAuthenticatedSessionCookie', () => {
  test('mengabaikan cookie CDN/analitik/CSRF serta domain lain dan mengenali cookie sesi Muse', () => {
    expect(
      hasAuthenticatedSessionCookie([
        { name: '__cf_bm', domain: '.muse.ai', httpOnly: true },
        { name: 'cf_clearance', domain: '.muse.ai', httpOnly: true },
        { name: '_ga', domain: '.muse.ai', httpOnly: false },
        { name: '_ga_XYZ123', domain: '.muse.ai', httpOnly: false },
        { name: 'csrftoken', domain: 'muse.ai', httpOnly: false },
        { name: 'g_state', domain: 'muse.ai', httpOnly: false },
        { name: 'session_id', domain: 'accounts.google.com', httpOnly: true }
      ])
    ).toBe(false)

    expect(
      hasAuthenticatedSessionCookie([{ name: 'muse_sess', domain: '.muse.ai', httpOnly: true }])
    ).toBe(true)

    expect(
      hasAuthenticatedSessionCookie([{ name: 'next-auth.session-token', domain: 'muse.ai', httpOnly: false }])
    ).toBe(true)
  })
})

describe('isMuseLoginUrl', () => {
  test('membedakan halaman login muse.ai dari halaman aktif, chrome-error, dan domain lain', () => {
    expect(isMuseLoginUrl('https://muse.ai/login')).toBe(true)
    expect(isMuseLoginUrl('https://www.muse.ai/signin?next=/')).toBe(true)
    expect(isMuseLoginUrl('https://app.muse.ai/sign-in')).toBe(true)
    expect(isMuseLoginUrl('https://muse.ai/auth/login')).toBe(true)

    expect(isMuseLoginUrl('https://muse.ai/')).toBe(false)
    expect(isMuseLoginUrl('https://muse.ai/videos')).toBe(false)
    expect(isMuseLoginUrl('chrome-error://chromewebdata/')).toBe(false)
    expect(isMuseLoginUrl('https://accounts.google.com/login')).toBe(false)
  })
})
