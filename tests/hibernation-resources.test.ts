import { describe, expect, test } from 'vitest'
import { evaluateExitRisks, evaluateHibernationDecision } from '../src/main/core/hibernation-policy'
import {
  canOpenAdditionalPage,
  createPressureState,
  evaluatePressureStep
} from '../src/main/core/resource-monitor'

describe('Hibernation policy Cinema Studio', () => {
  test('melindungi halaman yang sedang render, login, unduh, atau Keep Awake', () => {
    const base = { keepAwake: false, isRendering: false, hasActiveLogin: false, hasActiveDownload: false }

    expect(evaluateHibernationDecision({ isVisible: false, protection: base }).canRelease).toBe(true)
    expect(evaluateHibernationDecision({ isVisible: true, protection: base }).canRelease).toBe(false)
    expect(evaluateHibernationDecision({ isVisible: false, protection: { ...base, isRendering: true } }).canRelease).toBe(false)
    expect(evaluateHibernationDecision({ isVisible: false, protection: { ...base, hasActiveLogin: true } }).canRelease).toBe(false)
    expect(evaluateHibernationDecision({ isVisible: false, protection: { ...base, hasActiveDownload: true } }).canRelease).toBe(false)
    expect(evaluateHibernationDecision({ isVisible: false, protection: { ...base, keepAwake: true } }).canRelease).toBe(false)

    // Keep Awake saja tidak memunculkan dialog konfirmasi keluar
    expect(evaluateExitRisks({ ...base, keepAwake: true })).toEqual([])
    expect(evaluateExitRisks({ ...base, isRendering: true }).length).toBe(1)
  })
})

describe('Resource pressure & hysteresis 30 detik', () => {
  test('kritis < 0.75 GiB, tertekan < 1.25 GiB, pulih setelah 30 detik stabil', () => {
    let st = createPressureState()
    st = evaluatePressureStep(st, { freeRamGiB: 0.6, cpuPct: 20, nowUtc: 0 })
    expect(st.pressure).toBe('critical')
    expect(canOpenAdditionalPage({ pressure: 'critical', systemFreeRamGiB: 0.6, estimatedPageCostMB: 220 }).allowed).toBe(false)

    st = evaluatePressureStep(st, { freeRamGiB: 2.2, cpuPct: 20, nowUtc: 10_000 })
    expect(st.pressure).toBe('pressured')

    st = evaluatePressureStep(st, { freeRamGiB: 2.2, cpuPct: 20, nowUtc: 35_000 })
    expect(st.pressure).toBe('pressured')

    st = evaluatePressureStep(st, { freeRamGiB: 2.2, cpuPct: 20, nowUtc: 40_000 })
    expect(st.pressure).toBe('normal')
    expect(canOpenAdditionalPage({ pressure: 'normal', systemFreeRamGiB: 2.5, estimatedPageCostMB: 220 }).allowed).toBe(true)
  })
})
