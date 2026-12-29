import { describe, expect, test } from 'vitest'
import { CheckScheduler, evaluateExitRisks, evaluateHibernationDecision } from '../src/main/core/hibernation-policy'
import {
  canOpenAdditionalPage,
  createPressureState,
  evaluateDiskGuard,
  evaluatePressureStep
} from '../src/main/core/resource-monitor'
import type { ProfileProtectionState, VideoJob } from '../src/shared/types'

function baseProtection(overrides: Partial<ProfileProtectionState> = {}): ProfileProtectionState {
  return {
    reasons: [],
    keepAwake: false,
    hasDirtyPrompt: false,
    hasActiveLogin: false,
    hasActiveUpload: false,
    hasActiveDownload: false,
    hasOpenPreview: false,
    hasPendingApproval: false,
    hasUncertainSend: false,
    hasPageDependentJob: false,
    ...overrides
  }
}

describe('T14 & T15 — HB-01 4-tier hibernation & RC-01 exit risks', () => {
  test('halaman aman dilepas segera saat tidak terlihat', () => {
    const dec = evaluateHibernationDecision({ isVisible: false, protection: baseProtection(), activeJobs: [], k4Verified: false })
    expect(dec.canRelease).toBe(true)
    expect(dec.tier).toBe(4)
  })

  test('setiap kondisi Tier 1 dan Tier 2 melindungi halaman dari hibernasi', () => {
    const flags: Array<keyof ProfileProtectionState> = [
      'keepAwake',
      'hasDirtyPrompt',
      'hasActiveLogin',
      'hasActiveUpload',
      'hasActiveDownload',
      'hasOpenPreview',
      'hasPendingApproval',
      'hasUncertainSend',
      'hasPageDependentJob'
    ]
    for (const flag of flags) {
      const dec = evaluateHibernationDecision({
        isVisible: false,
        protection: baseProtection({ [flag]: true }),
        activeJobs: [],
        k4Verified: true
      })
      expect(dec.canRelease).toBe(false)
    }
  })

  test('tugas mandiri server hanya boleh dilepas jika bukti K4 terverifikasi', () => {
    const job: VideoJob = {
      id: 'j1',
      attemptId: 'a1',
      profileId: 'p1',
      title: 'Render',
      promptSummary: '',
      status: 'processing',
      downloadState: 'not_local',
      needsPage: false,
      serverIndependent: true,
      externalJobRef: 'ext',
      resultUrl: null,
      mediaId: null,
      failureReason: null,
      supersedesJobId: null,
      duplicateWarning: false,
      createdAtUtc: 0,
      updatedAtUtc: 0
    }
    expect(evaluateHibernationDecision({ isVisible: false, protection: baseProtection(), activeJobs: [job], k4Verified: false }).canRelease).toBe(false)
    const allowed = evaluateHibernationDecision({ isVisible: false, protection: baseProtection(), activeJobs: [job], k4Verified: true })
    expect(allowed.canRelease).toBe(true)
    expect(allowed.tier).toBe(3)
  })

  test('RC-01: Keep Awake SAJA tidak memunculkan dialog konfirmasi keluar', () => {
    expect(evaluateExitRisks(baseProtection({ keepAwake: true }), [])).toEqual([])
    expect(evaluateExitRisks(baseProtection({ hasActiveDownload: true }), []).length).toBeGreaterThan(0)
  })
})

describe('T16 — PF-01 pengendalian beban & hysteresis 30 detik', () => {
  test('memori kritis, tertekan, dan pulih setelah 30 detik stabil', () => {
    let st = createPressureState()
    st = evaluatePressureStep(st, { freeRamGiB: 0.6, cpuPct: 20, nowUtc: 0 })
    expect(st.pressure).toBe('critical')

    // 20 detik belum cukup untuk pulih
    st = evaluatePressureStep(st, { freeRamGiB: 2.0, cpuPct: 20, nowUtc: 1000 })
    expect(st.pressure).toBe('pressured')
    st = evaluatePressureStep(st, { freeRamGiB: 2.0, cpuPct: 20, nowUtc: 21_000 })
    expect(st.pressure).toBe('pressured')

    // >= 30 detik stabil -> kembali normal
    st = evaluatePressureStep(st, { freeRamGiB: 2.0, cpuPct: 20, nowUtc: 32_000 })
    expect(st.pressure).toBe('normal')

    // CPU tinggi 2 sampel berurutan -> tertekan
    st = evaluatePressureStep(st, { freeRamGiB: 3.0, cpuPct: 75, nowUtc: 37_000 })
    expect(st.pressure).toBe('normal')
    st = evaluatePressureStep(st, { freeRamGiB: 3.0, cpuPct: 72, nowUtc: 42_000 })
    expect(st.pressure).toBe('pressured')

    expect(canOpenAdditionalPage({ pressure: 'pressured', systemFreeRamGiB: 2.5, estimatedPageCostMB: 200 }).allowed).toBe(false)
    expect(canOpenAdditionalPage({ pressure: 'normal', systemFreeRamGiB: 1.3, estimatedPageCostMB: 250 }).allowed).toBe(false)
    expect(canOpenAdditionalPage({ pressure: 'normal', systemFreeRamGiB: 3.0, estimatedPageCostMB: 250 }).allowed).toBe(true)
  })
})

describe('T20 — MD-02 & NF-05 hysteresis ruang disk 15 GB / 17 GB', () => {
  test('15.0 GB normal, 14.9 GB memicu peringatan, 16 GB tetap latched, 17 GB pulih', () => {
    const r1 = evaluateDiskGuard(false, 15_000_000_000)
    expect(r1.warningActive).toBe(false)

    const r2 = evaluateDiskGuard(false, 14_900_000_000)
    expect(r2.warningActive).toBe(true)
    expect(r2.shouldNotify).toBe(true)

    const r3 = evaluateDiskGuard(true, 16_000_000_000)
    expect(r3.warningActive).toBe(true)
    expect(r3.shouldNotify).toBe(false)

    const r4 = evaluateDiskGuard(true, 17_000_000_000)
    expect(r4.warningActive).toBe(false)
    expect(r4.shouldNotify).toBe(false)
  })
})

describe('T09 — PF-02 CheckScheduler deduplikasi & backoff', () => {
  test('tanpa K3 menolak latar, satu pemeriksaan per waktu, dan backoff eksponensial', () => {
    let now = 0
    const sched = new CheckScheduler(() => now)
    expect(sched.canSchedule('p1', 'general', { k3Verified: false, isBackground: true, isAuthenticated: true })).toBe(false)
    expect(sched.canSchedule('p1', 'general', { k3Verified: true, isBackground: true, isAuthenticated: true })).toBe(true)

    sched.markStarted('p1', 'general')
    expect(sched.canSchedule('p2', 'general', { k3Verified: true, isBackground: true, isAuthenticated: true })).toBe(false)

    const d1 = sched.markFailure('p1', 'general')
    expect(d1).toBe(60_000)
    expect(sched.canSchedule('p1', 'general', { k3Verified: true, isBackground: true, isAuthenticated: true })).toBe(false)
    now += 61_000
    expect(sched.canSchedule('p1', 'general', { k3Verified: true, isBackground: true, isAuthenticated: true })).toBe(true)
  })
})
