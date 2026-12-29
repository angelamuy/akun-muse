import { describe, expect, test } from 'vitest'
import {
  computeDashboardCounts,
  computeMinimalCircularArc,
  computeProfileStatus,
  computeRemainingPct,
  computeResetEstimate,
  computeStatisticsTable,
  evaluateResetDisplay
} from '../src/shared/quota-engine'
import type { LimitTransition, ProfileRecord, QuotaObservation, VideoJob } from '../src/shared/types'

function makeProfile(id: string, alias: string, authState: ProfileRecord['authState'] = 'authenticated'): ProfileRecord {
  return {
    id,
    alias,
    avatarColor: '#0064E0',
    icon: 'initials',
    sortOrder: 0,
    lastUrl: 'https://muse.ai',
    zoomFactor: 1,
    authState,
    authCheckedAtUtc: 1000,
    sessionEpoch: 1,
    lastUsedAtUtc: null,
    createdAtUtc: 1000,
    updatedAtUtc: 1000,
    sourceLegacyId: null
  }
}

function makeObs(overrides: Partial<QuotaObservation>): QuotaObservation {
  return {
    id: overrides.id ?? Math.random().toString(),
    profileId: overrides.profileId ?? 'p',
    quotaType: overrides.quotaType ?? 'general',
    status: overrides.status ?? 'available',
    remainingPct: overrides.remainingPct !== undefined ? overrides.remainingPct : 75,
    usedValue: overrides.usedValue ?? null,
    capacityValue: overrides.capacityValue ?? null,
    unit: overrides.unit ?? 'kredit',
    periodRule: overrides.periodRule ?? 'daily',
    planName: overrides.planName ?? 'pro',
    officialResetAtUtc: overrides.officialResetAtUtc ?? null,
    timeZone: overrides.timeZone ?? 'Asia/Jakarta',
    observedAtUtc: overrides.observedAtUtc ?? 1_700_000_000_000,
    validUntilUtc: overrides.validUntilUtc ?? null,
    source: overrides.source ?? 'official',
    ruleVersion: 1,
    quality: overrides.quality ?? 'valid',
    seq: overrides.seq ?? 1,
    sessionEpoch: overrides.sessionEpoch ?? 1,
    conflict: overrides.conflict ?? false
  }
}

describe('T05 — Contoh 5 profil PRD Bagian 6', () => {
  test('menghasilkan 5 total, 2 READY, 1 VIDEO LIMIT, 1 LIMIT, 1 LOGIN REQUIRED, 1 WORKING', () => {
    const now = 1_700_000_100_000
    const pA = makeProfile('A', 'Studio A', 'authenticated')
    const pB = makeProfile('B', 'Studio B', 'authenticated')
    const pC = makeProfile('C', 'Studio C', 'authenticated')
    const pD = makeProfile('D', 'Studio D', 'login_required')
    const pE = makeProfile('E', 'Studio E', 'authenticated')

    const obs: QuotaObservation[] = [
      makeObs({ profileId: 'A', quotaType: 'general', status: 'available', remainingPct: 75, observedAtUtc: now - 60_000 }),
      makeObs({ profileId: 'A', quotaType: 'video', status: 'limit', remainingPct: 0, observedAtUtc: now - 60_000 }),
      makeObs({ profileId: 'B', quotaType: 'general', status: 'available', remainingPct: 60, observedAtUtc: now - 60_000 }),
      makeObs({ profileId: 'C', quotaType: 'general', status: 'limit', remainingPct: 0, observedAtUtc: now - 60_000 })
    ]

    const jobs: VideoJob[] = [
      {
        id: 'j1',
        attemptId: 'att1',
        profileId: 'B',
        title: 'Video B',
        promptSummary: '',
        status: 'processing',
        downloadState: 'not_local',
        needsPage: false,
        serverIndependent: true,
        externalJobRef: 'ext-1',
        resultUrl: null,
        mediaId: null,
        failureReason: null,
        supersedesJobId: null,
        duplicateWarning: false,
        createdAtUtc: now - 120_000,
        updatedAtUtc: now - 60_000
      }
    ]

    const statuses = [pA, pB, pC, pD, pE].map((p) =>
      computeProfileStatus(p, obs, jobs, undefined, [], { nowUtc: now, online: true })
    )
    const counts = computeDashboardCounts(statuses)

    expect(counts.total).toBe(5)
    expect(counts.ready).toBe(2)
    expect(counts.videoLimit).toBe(1)
    expect(counts.limit).toBe(1)
    expect(counts.loginRequired).toBe(1)
    expect(counts.working).toBe(1)

    // A READY dan VIDEO LIMIT bersamaan
    expect(statuses[0].isReady).toBe(true)
    expect(statuses[0].isVideoLimit).toBe(true)
    // B READY, WORKING dan halaman tidur
    expect(statuses[1].isReady).toBe(true)
    expect(statuses[1].isWorking).toBe(true)
    expect(statuses[1].isSleeping).toBe(true)
  })
})

describe('T06 — DS-04 & DS-05 masa berlaku, offline, konflik, ganti sesi', () => {
  test('bukti READY kedaluwarsa setelah 30 menit atau saat offline', () => {
    const base = 1_700_000_000_000
    const p = makeProfile('p1', 'Alpha')
    const obs = [makeObs({ profileId: 'p1', status: 'available', observedAtUtc: base })]

    const fresh = computeProfileStatus(p, obs, [], undefined, [], { nowUtc: base + 10 * 60_000, online: true })
    expect(fresh.isReady).toBe(true)

    const offline = computeProfileStatus(p, obs, [], undefined, [], { nowUtc: base + 10 * 60_000, online: false })
    expect(offline.isReady).toBe(false)

    const expired = computeProfileStatus(p, obs, [], undefined, [], { nowUtc: base + 31 * 60_000, online: true })
    expect(expired.isReady).toBe(false)
    expect(expired.generalQuota.isExpired).toBe(true)
  })

  test('ganti sessionEpoch mengeluarkan observasi sesi lama', () => {
    const now = 1_700_000_000_000
    const p = { ...makeProfile('p1', 'Alpha'), sessionEpoch: 2 }
    const oldEpochObs = [makeObs({ profileId: 'p1', sessionEpoch: 1, observedAtUtc: now })]
    const st = computeProfileStatus(p, oldEpochObs, [], undefined, [], { nowUtc: now, online: true })
    expect(st.isReady).toBe(false)
    expect(st.generalQuota.status).toBe('unknown')
  })

  test('observasi lebih lama tidak menimpa observasi baru', () => {
    const base = 1_700_000_000_000
    const p = makeProfile('p1', 'Alpha')
    const obs = [
      makeObs({ id: 'old', profileId: 'p1', status: 'limit', remainingPct: 0, observedAtUtc: base, seq: 2 }),
      makeObs({ id: 'new', profileId: 'p1', status: 'available', remainingPct: 80, observedAtUtc: base + 60_000, seq: 1 })
    ]
    const st = computeProfileStatus(p, obs, [], undefined, [], { nowUtc: base + 65_000, online: true })
    expect(st.isReady).toBe(true)
    expect(st.generalQuota.remainingPct).toBe(80)
  })
})

describe('T07 — KU-01 & KU-02 validasi nilai dan countdown', () => {
  test('nol adalah sah; kosong, pembagi nol, 105%, satuan beda => null', () => {
    expect(computeRemainingPct({ remainingPct: 0 })).toBe(0)
    expect(computeRemainingPct({ usedValue: 100, capacityValue: 100 })).toBe(0)
    expect(computeRemainingPct({ remainingPct: null })).toBeNull()
    expect(computeRemainingPct({ usedValue: 10, capacityValue: 0 })).toBeNull()
    expect(computeRemainingPct({ remainingPct: 105 })).toBeNull()
    expect(computeRemainingPct({ usedValue: 10, capacityValue: 100, unit: 'kredit', usedUnit: 'menit' })).toBeNull()
  })

  test('countdown berhenti di 0 dan tidak menggulir jadwal ke periode baru', () => {
    const now = 1_700_000_100_000
    const passed = evaluateResetDisplay(now - 5000, 'Asia/Jakarta', null, now)
    expect(passed.kind).toBe('official_passed_awaiting')
    expect(passed.countdownMs).toBe(0)

    const estPassed = evaluateResetDisplay(null, null, { estimatedAtUtc: now - 1000, sampleCount: 5, lastObservedAtUtc: now - 86400_000, timeZone: 'Asia/Jakarta', periodRule: 'daily' }, now)
    expect(estPassed.kind).toBe('estimate_passed')
    expect(estPassed.countdownMs).toBe(0)
  })
})

describe('T08 — KU-05 estimasi waktu reset & perlintasan tengah malam', () => {
  function dailyWib(day: number, hour: number, min: number): number {
    // 2026-12-0X HH:MM WIB = UTC+7
    return Date.UTC(2026, 11, day, hour - 7, min, 0)
  }

  function makeTr(day: number, hour: number, min: number, overrides: Partial<LimitTransition> = {}): LimitTransition {
    const ts = dailyWib(day, hour, min)
    return {
      id: `t-${day}-${Math.random()}`,
      profileId: 'p1',
      quotaType: 'video',
      fromState: 'limit',
      toState: 'available',
      serviceTimeUtc: ts,
      observedAtUtc: ts,
      uncertaintyStartUtc: null,
      uncertaintyEndUtc: null,
      planName: 'pro',
      periodRule: 'daily',
      timeZone: 'Asia/Jakarta',
      scheduleGroup: null,
      isSharedSchedule: false,
      cycleKey: `cycle-${day}`,
      sampleQuality: 'valid',
      ...overrides
    }
  }

  test('5 siklus valid 07:00..07:04 WIB menghasilkan perkiraan 07:02 WIB', () => {
    const trs = [
      makeTr(1, 7, 0),
      makeTr(2, 7, 4),
      makeTr(3, 7, 2),
      makeTr(4, 7, 3),
      makeTr(5, 7, 1)
    ]
    const est = computeResetEstimate(
      trs,
      { profileId: 'p1', quotaType: 'video', periodRule: 'daily', planName: 'pro', timeZone: 'Asia/Jakarta', scheduleGroup: null, isSharedSchedule: false },
      dailyWib(6, 6, 0)
    )
    expect(est).not.toBeNull()
    expect(est!.sampleCount).toBe(5)
    expect(est!.estimatedAtUtc).toBe(dailyWib(6, 7, 2))
  })

  test('4 siklus ditolak; 5 profil dalam 1 siklus bersama dihitung 1 sampel', () => {
    const four = [makeTr(1, 7, 0), makeTr(2, 7, 1), makeTr(3, 7, 2), makeTr(4, 7, 3)]
    expect(
      computeResetEstimate(four, { profileId: 'p1', quotaType: 'video', periodRule: 'daily', planName: 'pro', timeZone: 'Asia/Jakarta', scheduleGroup: null, isSharedSchedule: false }, dailyWib(5, 6, 0))
    ).toBeNull()

    const sharedOneCycle = ['p1', 'p2', 'p3', 'p4', 'p5'].map((pid) =>
      makeTr(1, 7, 0, { profileId: pid, isSharedSchedule: true, scheduleGroup: 'g1', cycleKey: 'g1-2026-12-01' })
    )
    expect(
      computeResetEstimate(sharedOneCycle, { profileId: 'p1', quotaType: 'video', periodRule: 'daily', planName: 'pro', timeZone: 'Asia/Jakarta', scheduleGroup: 'g1', isSharedSchedule: true }, dailyWib(2, 6, 0))
    ).toBeNull()
  })

  test('rentang observasi 9 jam tanpa serviceTimeUtc dikecualikan', () => {
    const wide = [1, 2, 3, 4, 5].map((d) =>
      makeTr(d, 7, 0, {
        serviceTimeUtc: null,
        uncertaintyStartUtc: dailyWib(d - 1, 22, 0),
        uncertaintyEndUtc: dailyWib(d, 7, 0)
      })
    )
    expect(
      computeResetEstimate(wide, { profileId: 'p1', quotaType: 'video', periodRule: 'daily', planName: 'pro', timeZone: 'Asia/Jakarta', scheduleGroup: null, isSharedSchedule: false }, dailyWib(6, 6, 0))
    ).toBeNull()
  })

  test('sebaran > 30 menit ditolak; perlintasan tengah malam ditangani akurat', () => {
    const wideSpread = [makeTr(1, 7, 0), makeTr(2, 7, 10), makeTr(3, 7, 20), makeTr(4, 7, 30), makeTr(5, 7, 45)]
    expect(
      computeResetEstimate(wideSpread, { profileId: 'p1', quotaType: 'video', periodRule: 'daily', planName: 'pro', timeZone: 'Asia/Jakarta', scheduleGroup: null, isSharedSchedule: false }, dailyWib(6, 6, 0))
    ).toBeNull()

    const DAY_MS = 24 * 60 * 60_000
    const midnightArc = computeMinimalCircularArc([DAY_MS - 5 * 60_000, 5 * 60_000], DAY_MS)
    expect(midnightArc.span).toBe(10 * 60_000)
  })
})

describe('T27 — ST-01..03 statistik gabungan & poin persentase', () => {
  test('30/100 + 10/100 menghasilkan gabungan 20%', () => {
    const ts = Date.UTC(2026, 11, 10, 5, 0)
    const p1 = makeProfile('p1', 'A')
    const p2 = makeProfile('p2', 'B')
    const obs = [
      makeObs({ profileId: 'p1', usedValue: 30, capacityValue: 100, unit: 'kredit', periodRule: 'daily', observedAtUtc: ts }),
      makeObs({ profileId: 'p2', usedValue: 10, capacityValue: 100, unit: 'kredit', periodRule: 'daily', observedAtUtc: ts })
    ]
    const rows = computeStatisticsTable([p1, p2], obs, [], { profileId: null, quotaType: 'general', granularity: 'daily' }, 'Asia/Jakarta')
    expect(rows).toHaveLength(1)
    expect(rows[0].usagePct).toBe(20)
    expect(rows[0].usageDisplay).toBe('20%')
  })

  test('persentase saja menampilkan penurunan poin persentase tanpa melintasi reset', () => {
    const ts = Date.UTC(2026, 11, 10, 5, 0)
    const p1 = makeProfile('p1', 'A')
    const obs = [
      makeObs({ id: 'o1', profileId: 'p1', remainingPct: 75, usedValue: null, capacityValue: null, observedAtUtc: ts, seq: 1 }),
      makeObs({ id: 'o2', profileId: 'p1', remainingPct: 60, usedValue: null, capacityValue: null, observedAtUtc: ts + 60_000, seq: 2 })
    ]
    const rows = computeStatisticsTable([p1], obs, [], { profileId: 'p1', quotaType: 'general', granularity: 'daily' }, 'Asia/Jakarta')
    expect(rows[0].pointsDropped).toBe(15)
    expect(rows[0].usageDisplay).toBe('Turun 15 poin')
  })
})
