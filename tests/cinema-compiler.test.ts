import { describe, expect, test } from 'vitest'
import { createDefaultShotSpec } from '../src/shared/cinema-catalog'
import {
  compileMusePrompt,
  computeAccountAvailability,
  pickBestAccountForShot
} from '../src/shared/cinema-compiler'
import type { ProfileRecord, ProfileRuntimeStatus } from '../src/shared/types'

function makeProfile(id: string, overrides: Partial<ProfileRecord> = {}): ProfileRecord {
  return {
    id,
    alias: `Muse ${id}`,
    avatarColor: '#4F46E5',
    icon: 'initials',
    sortOrder: 0,
    lastUrl: 'https://muse.ai',
    zoomFactor: 1,
    authState: 'authenticated',
    authCheckedAtUtc: 0,
    sessionEpoch: 1,
    cooldownUntilUtc: null,
    cooldownNote: null,
    lastUsedAtUtc: null,
    createdAtUtc: 0,
    updatedAtUtc: 0,
    sourceLegacyId: null,
    ...overrides
  }
}

function makeRuntime(overrides: Partial<ProfileRuntimeStatus> = {}): ProfileRuntimeStatus {
  return {
    pageState: 'sleeping',
    keepAwake: false,
    isRendering: false,
    activeShotId: null,
    currentUrl: '',
    canGoBack: false,
    canGoForward: false,
    protection: { reasons: [], keepAwake: false, isRendering: false, hasActiveLogin: false, hasActiveDownload: false },
    ...overrides
  }
}

describe('compileMusePrompt', () => {
  test('memisahkan subjek dari kamera, menyusun tag @Image/@Video/@Audio 1-based, dan multi-beat', () => {
    const spec = {
      ...createDefaultShotSpec(),
      aspectRatio: '21:9' as const,
      durationSec: 20 as const,
      subject: 'Watchmaker',
      action: 'Lowers a brass gear',
      setting: 'Warm wood desk',
      cameraMotionId: 'slow_dolly_in',
      cameraRig: 'imax_70mm' as const,
      multiBeatEnabled: true,
      beats: [
        { id: 'b1', startSec: 0, endSec: 6, text: 'Establishing desk view' },
        { id: 'b2', startSec: 6, endSec: 20, text: 'Hands place the brass gear' }
      ],
      audioMode: 'dialogue_scene' as const,
      dialogueLine: 'Right on time.',
      ambienceSfx: 'Mechanical ticking'
    }

    const res = compileMusePrompt(spec, [
      { mediaId: 'm1', fileName: 'hero.png', kind: 'image', role: 'character' },
      { mediaId: 'm2', fileName: 'product.png', kind: 'image', role: 'product' },
      { mediaId: 'm3', fileName: 'prev.mp4', kind: 'video', role: 'extend_clip' },
      { mediaId: 'm4', fileName: 'voice.wav', kind: 'audio', role: 'style' }
    ])

    expect(res.prompt).toContain('@Image1')
    expect(res.prompt).toContain('@Image2')
    expect(res.prompt).toContain('@Video1')
    expect(res.prompt).toContain('@Audio1')
    expect(res.prompt).toContain('[TIMELINE]')
    expect(res.prompt).toContain('[00:00–00:06] Establishing desk view')
    expect(res.prompt).toContain('[00:06–00:20] Hands place the brass gear')
    expect(res.prompt).toContain('Camera motion stays independent from subject motion.')
    expect(res.prompt).toContain('Grand Format 70mm')
    expect(res.prompt).toContain('"Right on time."')
    expect(res.prompt).toContain('21:9 aspect ratio')
    expect(res.prompt).toContain('20s continuous shot')
  })

  test('mendukung mode muted tanpa audio', () => {
    const res = compileMusePrompt({ ...createDefaultShotSpec(), audioMode: 'muted' })
    expect(res.prompt).toContain('Muted, silent video')
    expect(res.checklist).toContain('Tanpa Audio')
  })
})

describe('computeAccountAvailability & pickBestAccountForShot', () => {
  test('memilih akun Siap yang tidak sedang render & mengabaikan login_required atau cooldown', () => {
    const now = 1_700_000_000_000
    const p1 = makeProfile('1', { lastUsedAtUtc: now - 10_000 }) // rendering
    const p2 = makeProfile('2', { cooldownUntilUtc: now + 60_000 }) // cooldown
    const p3 = makeProfile('3', { authState: 'login_required' }) // login required
    const p4 = makeProfile('4', { lastUsedAtUtc: now - 5_000 }) // ready

    expect(computeAccountAvailability(p1, makeRuntime({ isRendering: true }), now).state).toBe('rendering')
    expect(computeAccountAvailability(p2, undefined, now).state).toBe('cooldown')
    expect(computeAccountAvailability(p3, undefined, now).state).toBe('login_required')
    expect(computeAccountAvailability(p4, undefined, now).state).toBe('ready')

    const picked = pickBestAccountForShot([p1, p2, p3, p4], { '1': makeRuntime({ isRendering: true }) }, null, now)
    expect(picked?.id).toBe('4')

    // Setelah cooldown p2 selesai dan p2 paling lama tidak dipakai -> pilih p2
    const afterCooldown = now + 120_000
    const picked2 = pickBestAccountForShot([p1, p2, p3, p4], { '1': makeRuntime({ isRendering: true }) }, null, afterCooldown)
    expect(picked2?.id).toBe('2')
  })
})
