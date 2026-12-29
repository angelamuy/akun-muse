import {
  ESTIMATE_MAX_DISPERSION_MS,
  ESTIMATE_MAX_OBSERVATION_GAP_MS,
  ESTIMATE_MIN_SAMPLES,
  READY_TTL_MS
} from './constants'
import type {
  DashboardCounts,
  LimitTransition,
  ProfileComputedStatus,
  ProfileRecord,
  ProfileRuntimeStatus,
  QuotaDisplayInfo,
  QuotaObservation,
  QuotaType,
  ResetDisplayInfo,
  ResetEstimate,
  StatsQuery,
  StatsRow,
  VideoJob
} from './types'

const DAY_MS = 24 * 60 * 60_000
const WEEK_MS = 7 * DAY_MS

/**
 * KU-01: Hitung persentase sisa kuota dengan aturan ketat:
 * - 0 adalah nilai sah.
 * - Kosong, penyebut nol, periode/satuan tidak cocok, atau di luar 0..100 => null ("Belum diketahui").
 */
export function computeRemainingPct(input: {
  remainingPct?: number | null
  usedValue?: number | null
  capacityValue?: number | null
  unit?: string | null
  usedUnit?: string | null
  period?: string | null
  capacityPeriod?: string | null
}): number | null {
  if (input.remainingPct !== undefined && input.remainingPct !== null) {
    if (!Number.isFinite(input.remainingPct)) return null
    if (input.remainingPct < 0 || input.remainingPct > 100) return null
    return Math.round(input.remainingPct * 100) / 100
  }
  if (
    input.usedValue === undefined ||
    input.usedValue === null ||
    input.capacityValue === undefined ||
    input.capacityValue === null
  ) {
    return null
  }
  if (!Number.isFinite(input.usedValue) || !Number.isFinite(input.capacityValue)) return null
  if (input.capacityValue <= 0 || input.usedValue < 0) return null
  if (input.unit && input.usedUnit && input.unit !== input.usedUnit) return null
  if (input.period && input.capacityPeriod && input.period !== input.capacityPeriod) return null
  const remaining = ((input.capacityValue - input.usedValue) / input.capacityValue) * 100
  if (remaining < 0 || remaining > 100) return null
  return Math.round(remaining * 100) / 100
}

function getLocalOffsetMs(tsUtc: number, timeZone: string): number {
  try {
    const dtf = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    })
    const parts = Object.fromEntries(dtf.formatToParts(new Date(tsUtc)).map((p) => [p.type, p.value]))
    const hour = Number(parts.hour) === 24 ? 0 : Number(parts.hour)
    const asUtc = Date.UTC(
      Number(parts.year),
      Number(parts.month) - 1,
      Number(parts.day),
      hour,
      Number(parts.minute),
      Number(parts.second)
    )
    return asUtc - tsUtc
  } catch {
    return -new Date(tsUtc).getTimezoneOffset() * 60_000
  }
}

function isValidTimeZone(tz: string | null | undefined): tz is string {
  if (!tz) return false
  try {
    Intl.DateTimeFormat('en-US', { timeZone: tz })
    return true
  } catch {
    return false
  }
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

/**
 * Menghitung busur melingkar terkecil (dalam ms) yang mencakup semua titik pada siklus `[0, periodMs)`.
 * Menangani perlintasan tengah malam (mis. 23:55 dan 00:05 memiliki rentang 10 menit, bukan 23 jam 50 menit).
 */
export function computeMinimalCircularArc(offsets: number[], periodMs: number): { span: number; medianOffset: number } {
  const norm = offsets.map((o) => ((o % periodMs) + periodMs) % periodMs).sort((a, b) => a - b)
  if (norm.length === 1) return { span: 0, medianOffset: norm[0] }
  let maxGap = -1
  let gapIndex = 0
  for (let i = 0; i < norm.length; i++) {
    const next = i === norm.length - 1 ? norm[0] + periodMs : norm[i + 1]
    const gap = next - norm[i]
    if (gap > maxGap) {
      maxGap = gap
      gapIndex = i
    }
  }
  const span = periodMs - maxGap
  const start = norm[(gapIndex + 1) % norm.length]
  const unwrapped = norm.map((v) => {
    const shifted = v - start
    return shifted < 0 ? shifted + periodMs : shifted
  })
  const medShifted = median(unwrapped)
  const medianOffset = ((start + medShifted) % periodMs + periodMs) % periodMs
  return { span, medianOffset }
}

/**
 * KU-05: Perkiraan waktu reset dari histori transisi `limit -> available`.
 * - Minimal 5 sampel valid (siklus harian atau mingguan).
 * - Jadwal bersama: beberapa profil pada satu siklus digabung menjadi 1 sampel median.
 * - Rentang observasi lebar (> 15 menit) tanpa serviceTimeUtc diabaikan.
 * - Jika sebaran busur melingkar 5 siklus terakhir > 30 menit, tidak tampilkan estimasi.
 */
export function computeResetEstimate(
  transitions: LimitTransition[],
  criteria: {
    profileId: string
    quotaType: QuotaType
    periodRule: string | null
    planName: string | null
    timeZone: string | null
    scheduleGroup: string | null
    isSharedSchedule: boolean
  },
  nowUtc: number
): ResetEstimate | null {
  if (criteria.periodRule !== 'daily' && criteria.periodRule !== 'weekly') return null
  if (!isValidTimeZone(criteria.timeZone)) return null
  const periodMs = criteria.periodRule === 'daily' ? DAY_MS : WEEK_MS

  const relevant = transitions.filter((tr) => {
    if (tr.quotaType !== criteria.quotaType) return false
    if (tr.toState !== 'available' || tr.fromState !== 'limit') return false
    if (tr.sampleQuality !== 'valid') return false
    if (tr.periodRule !== criteria.periodRule) return false
    if (tr.timeZone !== criteria.timeZone) return false
    if ((tr.planName ?? null) !== (criteria.planName ?? null)) return false
    if (criteria.isSharedSchedule && criteria.scheduleGroup) {
      return tr.isSharedSchedule && tr.scheduleGroup === criteria.scheduleGroup
    }
    return tr.profileId === criteria.profileId
  })

  // Ekstrak titik waktu yang valid (serviceTime atau midpoint dari rentang <= 15 menit)
  const cycleBuckets = new Map<string, { ts: number[]; maxObserved: number }>()
  for (const tr of relevant) {
    let pointUtc: number | null = null
    if (tr.serviceTimeUtc !== null && Number.isFinite(tr.serviceTimeUtc)) {
      pointUtc = tr.serviceTimeUtc
    } else if (
      tr.uncertaintyStartUtc !== null &&
      tr.uncertaintyEndUtc !== null &&
      tr.uncertaintyEndUtc >= tr.uncertaintyStartUtc &&
      tr.uncertaintyEndUtc - tr.uncertaintyStartUtc <= ESTIMATE_MAX_OBSERVATION_GAP_MS
    ) {
      pointUtc = (tr.uncertaintyStartUtc + tr.uncertaintyEndUtc) / 2
    }
    if (pointUtc === null) continue
    const key = tr.cycleKey || `${tr.profileId}:${tr.id}`
    const bucket = cycleBuckets.get(key) ?? { ts: [], maxObserved: 0 }
    bucket.ts.push(pointUtc)
    bucket.maxObserved = Math.max(bucket.maxObserved, tr.observedAtUtc)
    cycleBuckets.set(key, bucket)
  }

  // Gabungkan tiap siklus dengan median
  const samples = [...cycleBuckets.values()]
    .map((b) => ({ tsUtc: median(b.ts), observedAtUtc: b.maxObserved }))
    .sort((a, b) => a.tsUtc - b.tsUtc)

  if (samples.length < ESTIMATE_MIN_SAMPLES) return null
  const recent = samples.slice(-ESTIMATE_MIN_SAMPLES)

  // Hitung posisi waktu relatif terhadap awal hari / minggu (Senin 00:00) lokal
  const offsets = recent.map((s) => {
    const localMs = s.tsUtc + getLocalOffsetMs(s.tsUtc, criteria.timeZone!)
    if (criteria.periodRule === 'daily') {
      return ((localMs % DAY_MS) + DAY_MS) % DAY_MS
    }
    // Unix epoch 1970-01-01 adalah Kamis (offset +3 hari ke Senin)
    const weekAligned = localMs + 3 * DAY_MS
    return ((weekAligned % WEEK_MS) + WEEK_MS) % WEEK_MS
  })

  const { span, medianOffset } = computeMinimalCircularArc(offsets, periodMs)
  if (span > ESTIMATE_MAX_DISPERSION_MS) return null

  const lastSample = recent[recent.length - 1]
  const lastLocalMs = lastSample.tsUtc + getLocalOffsetMs(lastSample.tsUtc, criteria.timeZone)
  const localNowMs = nowUtc + getLocalOffsetMs(nowUtc, criteria.timeZone)

  let projectedLocalMs: number
  if (criteria.periodRule === 'daily') {
    const baseDayStart = Math.floor(lastLocalMs / DAY_MS) * DAY_MS
    projectedLocalMs = baseDayStart + medianOffset
    while (projectedLocalMs <= lastLocalMs + 60_000) projectedLocalMs += DAY_MS
    // Jika masih di siklus yang sedang ditunggu (belum ada observasi baru), tahan di siklus tersebut tanpa menggulir lewat masa lalu tanpa bukti
    void localNowMs
  } else {
    const weekAligned = lastLocalMs + 3 * DAY_MS
    const baseWeekStart = Math.floor(weekAligned / WEEK_MS) * WEEK_MS - 3 * DAY_MS
    projectedLocalMs = baseWeekStart + medianOffset
    while (projectedLocalMs <= lastLocalMs + 60_000) projectedLocalMs += WEEK_MS
  }

  const estOffset = getLocalOffsetMs(projectedLocalMs, criteria.timeZone)
  const estimatedAtUtc = Math.round(projectedLocalMs - estOffset)

  return {
    estimatedAtUtc,
    sampleCount: recent.length,
    lastObservedAtUtc: Math.max(...recent.map((s) => s.observedAtUtc)),
    timeZone: criteria.timeZone,
    periodRule: criteria.periodRule
  }
}

/**
 * KU-02: Prioritaskan jadwal resmi > estimasi > tidak diketahui.
 * Hentikan hitungan mundur di nol dan jangan menggulir tanggal ke periode baru.
 */
export function evaluateResetDisplay(
  officialResetAtUtc: number | null,
  officialTimeZone: string | null,
  estimate: ResetEstimate | null,
  nowUtc: number
): ResetDisplayInfo {
  if (officialResetAtUtc !== null && Number.isFinite(officialResetAtUtc)) {
    const diff = officialResetAtUtc - nowUtc
    return {
      kind: diff <= 0 ? 'official_passed_awaiting' : 'official',
      targetUtc: officialResetAtUtc,
      countdownMs: Math.max(0, diff),
      timeZone: officialTimeZone
    }
  }
  if (estimate) {
    const diff = estimate.estimatedAtUtc - nowUtc
    return {
      kind: diff <= 0 ? 'estimate_passed' : 'estimate',
      targetUtc: estimate.estimatedAtUtc,
      countdownMs: Math.max(0, diff),
      sampleCount: estimate.sampleCount,
      lastObservedAtUtc: estimate.lastObservedAtUtc,
      timeZone: estimate.timeZone
    }
  }
  return {
    kind: 'unknown',
    targetUtc: null,
    countdownMs: 0,
    timeZone: null
  }
}

function latestValidObservation(
  observations: QuotaObservation[],
  profile: ProfileRecord,
  quotaType: QuotaType
): QuotaObservation | null {
  const candidates = observations
    .filter((o) => o.profileId === profile.id && o.quotaType === quotaType && o.sessionEpoch === profile.sessionEpoch)
    .sort((a, b) => b.observedAtUtc - a.observedAtUtc || b.seq - a.seq)
  return candidates[0] ?? null
}

function evaluateQuotaDisplay(
  obs: QuotaObservation | null,
  estimate: ResetEstimate | null,
  nowUtc: number,
  online: boolean
): QuotaDisplayInfo {
  if (!obs) {
    return {
      status: 'unknown',
      remainingPct: null,
      usedValue: null,
      capacityValue: null,
      unit: null,
      source: null,
      observedAtUtc: null,
      validUntilUtc: null,
      isExpired: false,
      isStale: false,
      conflict: false,
      reset: evaluateResetDisplay(null, null, estimate, nowUtc)
    }
  }

  const expiryCandidates = [obs.observedAtUtc + READY_TTL_MS]
  if (obs.validUntilUtc !== null) expiryCandidates.push(obs.validUntilUtc)
  if (obs.officialResetAtUtc !== null && obs.officialResetAtUtc > obs.observedAtUtc) {
    expiryCandidates.push(obs.officialResetAtUtc)
  }
  const effectiveValidUntil = Math.min(...expiryCandidates)
  const isExpired = nowUtc >= effectiveValidUntil
  const isStale = isExpired || !online

  return {
    status: obs.status,
    remainingPct: computeRemainingPct({
      remainingPct: obs.remainingPct,
      usedValue: obs.usedValue,
      capacityValue: obs.capacityValue,
      unit: obs.unit
    }),
    usedValue: obs.usedValue,
    capacityValue: obs.capacityValue,
    unit: obs.unit,
    source: obs.source,
    observedAtUtc: obs.observedAtUtc,
    validUntilUtc: effectiveValidUntil,
    isExpired,
    isStale,
    conflict: obs.conflict,
    reset: evaluateResetDisplay(obs.officialResetAtUtc, obs.timeZone, estimate, nowUtc)
  }
}

const ACTIVE_JOB_STATES = new Set(['sending', 'processing', 'needs_action', 'uncertain'])

/**
 * DS-01..05: Hitung seluruh status ortogonal satu profil secara murni.
 */
export function computeProfileStatus(
  profile: ProfileRecord,
  observations: QuotaObservation[],
  jobs: VideoJob[],
  runtime: ProfileRuntimeStatus | undefined,
  transitions: LimitTransition[],
  opts: { nowUtc: number; online: boolean }
): ProfileComputedStatus {
  const { nowUtc, online } = opts
  const genObs = latestValidObservation(observations, profile, 'general')
  const vidObs = latestValidObservation(observations, profile, 'video')

  const generalEstimate = genObs
    ? computeResetEstimate(
        transitions,
        {
          profileId: profile.id,
          quotaType: 'general',
          periodRule: genObs.periodRule,
          planName: genObs.planName,
          timeZone: genObs.timeZone,
          scheduleGroup: null,
          isSharedSchedule: false
        },
        nowUtc
      )
    : null

  const videoEstimate = vidObs
    ? computeResetEstimate(
        transitions,
        {
          profileId: profile.id,
          quotaType: 'video',
          periodRule: vidObs.periodRule,
          planName: vidObs.planName,
          timeZone: vidObs.timeZone,
          scheduleGroup: null,
          isSharedSchedule: false
        },
        nowUtc
      )
    : null

  const generalQuota = evaluateQuotaDisplay(genObs, generalEstimate, nowUtc, online)
  const videoQuota = evaluateQuotaDisplay(vidObs, videoEstimate, nowUtc, online)

  const profileJobs = jobs.filter((j) => j.profileId === profile.id)
  const isWorking = profileJobs.some((j) => ACTIVE_JOB_STATES.has(j.status))
  const needsAction = profileJobs.some((j) => j.status === 'needs_action')
  const hasUncertainJob = profileJobs.some((j) => j.status === 'uncertain')

  const isLoginRequired = profile.authState === 'login_required'
  const isLimit = !isLoginRequired && generalQuota.status === 'limit'
  const isVideoLimit = !isLoginRequired && videoQuota.status === 'limit'

  // DS-01 & DS-05: READY hanya jika login sah, bukti kuota umum tersedia & belum kedaluwarsa, tidak offline, tidak konflik, dan tidak limit umum.
  const isReady =
    !isLoginRequired &&
    profile.authState === 'authenticated' &&
    online &&
    generalQuota.status === 'available' &&
    !generalQuota.isExpired &&
    !generalQuota.conflict &&
    !isLimit

  const isChecking = runtime?.checking ?? false
  const isSleeping = !runtime || runtime.pageState === 'sleeping'

  const needsReview =
    isLoginRequired ||
    hasUncertainJob ||
    needsAction ||
    generalQuota.conflict ||
    videoQuota.conflict ||
    (generalQuota.status === 'unknown' && !isChecking) ||
    generalQuota.isExpired ||
    generalQuota.reset.kind === 'official_passed_awaiting' ||
    videoQuota.reset.kind === 'official_passed_awaiting' ||
    videoQuota.reset.kind === 'estimate_passed'

  return {
    profileId: profile.id,
    isReady,
    isVideoLimit,
    isLimit,
    isLoginRequired,
    isWorking,
    isChecking,
    isSleeping,
    needsReview,
    needsAction,
    generalQuota,
    videoQuota
  }
}

export function computeDashboardCounts(statuses: ProfileComputedStatus[]): DashboardCounts {
  return {
    total: statuses.length,
    ready: statuses.filter((s) => s.isReady).length,
    videoLimit: statuses.filter((s) => s.isVideoLimit).length,
    limit: statuses.filter((s) => s.isLimit).length,
    loginRequired: statuses.filter((s) => s.isLoginRequired).length,
    working: statuses.filter((s) => s.isWorking).length,
    needsReview: statuses.filter((s) => s.needsReview).length
  }
}

export function formatCountdown(ms: number): string {
  if (ms <= 0) return '0m'
  const totalSec = Math.floor(ms / 1000)
  const days = Math.floor(totalSec / 86400)
  const hours = Math.floor((totalSec % 86400) / 3600)
  const mins = Math.floor((totalSec % 3600) / 60)
  if (days > 0) return `${days}h ${hours}j`
  if (hours > 0) return `${hours}j ${mins}m`
  if (mins > 0) return `${mins}m`
  return `${totalSec}d`
}

function localPeriodBucket(tsUtc: number, granularity: StatsQuery['granularity'], timeZone: string): { key: string; label: string } {
  const offset = getLocalOffsetMs(tsUtc, timeZone)
  const local = new Date(tsUtc + offset)
  const y = local.getUTCFullYear()
  const m = String(local.getUTCMonth() + 1).padStart(2, '0')
  const d = String(local.getUTCDate()).padStart(2, '0')
  if (granularity === 'daily') return { key: `${y}-${m}-${d}`, label: `${d}/${m}/${y}` }
  if (granularity === 'monthly') return { key: `${y}-${m}`, label: `${m}/${y}` }
  // Weekly starting Monday
  const day = local.getUTCDay()
  const diffToMon = day === 0 ? -6 : 1 - day
  const monday = new Date(local.getTime() + diffToMon * DAY_MS)
  const wy = monday.getUTCFullYear()
  const wm = String(monday.getUTCMonth() + 1).padStart(2, '0')
  const wd = String(monday.getUTCDate()).padStart(2, '0')
  return { key: `${wy}-${wm}-${wd}`, label: `Minggu ${wd}/${wm}/${wy}` }
}

/**
 * ST-01..03: Statistik gabungan tanpa angka menyesatkan.
 * - Jika kapasitas & satuan kompatibel: 100 * sum(used) / sum(capacity).
 * - Jika hanya persentase sisa: tampilkan penurunan poin persentase per profil per siklus (tanpa melintasi reset).
 * - Tidak pernah mengisi data hilang sebagai 0%.
 */
export function computeStatisticsTable(
  profiles: ProfileRecord[],
  observations: QuotaObservation[],
  transitions: LimitTransition[],
  query: StatsQuery,
  timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Jakarta'
): StatsRow[] {
  const targetProfiles = query.profileId ? profiles.filter((p) => p.id === query.profileId) : profiles
  const targetIds = new Set(targetProfiles.map((p) => p.id))
  const totalTarget = targetProfiles.length

  const obsFiltered = observations.filter((o) => targetIds.has(o.profileId) && o.quotaType === query.quotaType)
  const trFiltered = transitions.filter((t) => targetIds.has(t.profileId) && t.quotaType === query.quotaType)

  const buckets = new Map<
    string,
    {
      label: string
      obs: QuotaObservation[]
      transitions: LimitTransition[]
    }
  >()

  for (const o of obsFiltered) {
    const b = localPeriodBucket(o.observedAtUtc, query.granularity, timeZone)
    const entry = buckets.get(b.key) ?? { label: b.label, obs: [], transitions: [] }
    entry.obs.push(o)
    buckets.set(b.key, entry)
  }
  for (const t of trFiltered) {
    const b = localPeriodBucket(t.observedAtUtc, query.granularity, timeZone)
    const entry = buckets.get(b.key) ?? { label: b.label, obs: [], transitions: [] }
    entry.transitions.push(t)
    buckets.set(b.key, entry)
  }

  return [...buckets.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([key, bucket]) => {
      const coveredProfileIds = new Set([
        ...bucket.obs.map((o) => o.profileId),
        ...bucket.transitions.map((t) => t.profileId)
      ])
      const covered = coveredProfileIds.size
      const isPartial = totalTarget > 0 && covered < totalTarget
      const coverageText =
        totalTarget > 0 ? (isPartial ? `Sebagian (${covered} dari ${totalTarget} profil)` : `${covered} dari ${totalTarget} profil`) : '0 profil'

      // Ambil observasi terbaru tiap profil untuk agregasi kapasitas kompatibel
      const latestByProfile = new Map<string, QuotaObservation>()
      for (const o of [...bucket.obs].sort((a, b) => a.observedAtUtc - b.observedAtUtc || a.seq - b.seq)) {
        latestByProfile.set(o.profileId, o)
      }
      const latestList = [...latestByProfile.values()]

      const withCap = latestList.filter(
        (o) =>
          o.usedValue !== null &&
          o.capacityValue !== null &&
          o.capacityValue > 0 &&
          o.usedValue >= 0
      )
      const uniqueUnits = new Set(withCap.map((o) => o.unit ?? 'unit'))
      const uniquePeriods = new Set(withCap.map((o) => o.periodRule ?? 'default'))

      let usagePct: number | null = null
      let pointsDropped: number | null = null
      let usageDisplay = '-'
      let note: string | null = null

      if (withCap.length > 0 && uniqueUnits.size === 1 && uniquePeriods.size === 1 && withCap.length === covered) {
        const sumUsed = withCap.reduce((s, o) => s + (o.usedValue ?? 0), 0)
        const sumCap = withCap.reduce((s, o) => s + (o.capacityValue ?? 0), 0)
        if (sumCap > 0) {
          usagePct = Math.round((100 * sumUsed / sumCap) * 100) / 100
          usageDisplay = `${usagePct}%`
        }
      } else if (withCap.length > 0 && (uniqueUnits.size > 1 || uniquePeriods.size > 1)) {
        usageDisplay = '-'
        note = 'Satuan atau periode antarprofil tidak sebanding'
      } else if (query.profileId) {
        // ST-03: Penurunan poin persentase per profil dalam satu siklus (tidak melintasi reset)
        const sortedObs = [...bucket.obs]
          .filter((o) => o.remainingPct !== null)
          .sort((a, b) => a.observedAtUtc - b.observedAtUtc || a.seq - b.seq)
        const resetTimes = bucket.transitions
          .filter((t) => t.fromState === 'limit' && t.toState === 'available')
          .map((t) => t.observedAtUtc)
        if (sortedObs.length >= 2) {
          const first = sortedObs[0]
          const last = sortedObs[sortedObs.length - 1]
          const crossedReset = resetTimes.some((rt) => rt > first.observedAtUtc && rt <= last.observedAtUtc)
          if (!crossedReset && first.remainingPct !== null && last.remainingPct !== null && last.remainingPct <= first.remainingPct) {
            pointsDropped = Math.round((first.remainingPct - last.remainingPct) * 100) / 100
            usageDisplay = `Turun ${pointsDropped} poin`
          } else if (crossedReset) {
            usageDisplay = '-'
            note = 'Terdapat reset di tengah periode'
          }
        }
      } else {
        usageDisplay = '-'
        note = 'Kapasitas tidak tersedia untuk semua profil; lihat rincian per profil'
      }

      const sources = new Set(bucket.obs.map((o) => o.source))
      const sourceLabel =
        sources.size === 0
          ? '-'
          : sources.size === 1
            ? sources.has('official')
              ? 'Resmi'
              : sources.has('manual_observation')
                ? 'Pengamatan manual'
                : 'Perkiraan'
            : 'Campuran'

      const limitCount = bucket.transitions.filter((t) => t.toState === 'limit').length
      const recoveries = bucket.transitions
        .filter((t) => t.fromState === 'limit' && t.toState === 'available')
        .sort((a, b) => b.observedAtUtc - a.observedAtUtc)

      return {
        periodKey: key,
        periodLabel: bucket.label,
        timeZone,
        coverageText,
        isPartial,
        usageDisplay,
        usagePct,
        pointsDropped,
        sourceLabel,
        limitCount,
        lastRecoveredAtUtc: recoveries[0]?.observedAtUtc ?? null,
        note
      }
    })
}
