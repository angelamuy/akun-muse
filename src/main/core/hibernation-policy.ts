import { BACKOFF_MINUTES } from '../../shared/constants'
import type { ProfileProtectionState, VideoJob } from '../../shared/types'

export interface HibernationDecision {
  canRelease: boolean
  tier: 1 | 2 | 3 | 4
  reasons: string[]
}

/**
 * HB-01: Aturan 4 tingkat untuk menentukan apakah halaman boleh dilepas dari memori.
 * 1. Login, unggah, unduh aktif, pratinjau terbuka, persetujuan tertunda, prompt kotor, Keep Awake => PERTAHANKAN.
 * 2. Status tak pasti, pengiriman ambigu, tugas bergantung halaman => PERTAHANKAN.
 * 3. Tugas mandiri di server dengan bukti K4 valid & tanpa kondisi 1/2 => BOLEH LEPAS (WORKING + SLEEPING).
 * 4. Halaman menganggur & aman => BOLEH LEPAS SEGERA bila tidak terlihat.
 */
export function evaluateHibernationDecision(input: {
  isVisible: boolean
  protection: ProfileProtectionState
  activeJobs: VideoJob[]
  k4Verified: boolean
}): HibernationDecision {
  if (input.isVisible) {
    return { canRelease: false, tier: 4, reasons: ['Halaman sedang ditampilkan'] }
  }

  const p = input.protection
  const tier1: string[] = []
  if (p.hasActiveLogin) tier1.push('Sedang login')
  if (p.hasActiveUpload) tier1.push('Unggah aktif')
  if (p.hasActiveDownload) tier1.push('Unduhan aktif')
  if (p.hasOpenPreview) tier1.push('Pratinjau video terbuka')
  if (p.hasPendingApproval) tier1.push('Menunggu persetujuan')
  if (p.hasDirtyPrompt) tier1.push('Prompt belum dikirim')
  if (p.keepAwake) tier1.push('Keep Awake aktif')
  if (tier1.length > 0) {
    return { canRelease: false, tier: 1, reasons: tier1 }
  }

  const tier2: string[] = []
  if (p.hasUncertainSend) tier2.push('Pengiriman belum pasti')
  if (p.hasPageDependentJob) tier2.push('Tugas bergantung pada halaman terbuka')
  for (const j of input.activeJobs) {
    if (j.status === 'uncertain') {
      if (!tier2.includes('Pengiriman belum pasti')) tier2.push('Pengiriman belum pasti')
    } else if (j.status === 'needs_action') {
      return { canRelease: false, tier: 1, reasons: ['Menunggu persetujuan agen'] }
    } else if (j.status === 'sending' || (j.status === 'processing' && (j.needsPage || !j.serverIndependent || !input.k4Verified))) {
      if (!tier2.includes('Tugas bergantung pada halaman terbuka')) tier2.push('Tugas bergantung pada halaman terbuka')
    }
  }
  if (tier2.length > 0) {
    return { canRelease: false, tier: 2, reasons: tier2 }
  }

  const hasIndependentServerJob =
    input.k4Verified && input.activeJobs.some((j) => j.status === 'processing' && j.serverIndependent && !j.needsPage)
  if (hasIndependentServerJob) {
    return { canRelease: true, tier: 3, reasons: ['Pekerjaan berlangsung mandiri di server'] }
  }

  return { canRelease: true, tier: 4, reasons: [] }
}

/**
 * RC-01: Cek risiko nyata saat tombol X ditekan.
 * Catatan penting PRD: Keep Awake SAJA tidak memunculkan dialog konfirmasi keluar.
 */
export function evaluateExitRisks(protection: ProfileProtectionState, activeJobs: VideoJob[]): string[] {
  const risks: string[] = []
  if (protection.hasActiveLogin) risks.push('Login belum selesai')
  if (protection.hasActiveUpload) risks.push('Unggah sedang berlangsung')
  if (protection.hasActiveDownload) risks.push('Unduhan sedang berlangsung')
  if (protection.hasDirtyPrompt) risks.push('Prompt/draf belum aman')
  if (protection.hasPendingApproval || activeJobs.some((j) => j.status === 'needs_action')) {
    risks.push('Menunggu persetujuan agen')
  }
  if (protection.hasUncertainSend || activeJobs.some((j) => j.status === 'uncertain' || j.status === 'sending')) {
    risks.push('Status pengiriman belum pasti')
  }
  if (
    protection.hasPageDependentJob ||
    activeJobs.some((j) => j.status === 'processing' && (j.needsPage || !j.serverIndependent))
  ) {
    risks.push('Tugas masih bergantung pada halaman')
  }
  return risks
}

/**
 * PF-02: Antrean pemeriksaan satu-per-satu dengan deduplikasi dan backoff eksponensial (1, 5, 15, 60 menit).
 */
export class CheckScheduler {
  private inFlight = new Set<string>()
  private backoffCount = new Map<string, number>()
  private nextAllowedAt = new Map<string, number>()
  private activeRunning = false
  private readonly now: () => number

  constructor(now: () => number = () => Date.now()) {
    this.now = now
  }

  keyFor(profileId: string, kind: 'general' | 'video' | 'job'): string {
    return `${profileId}:${kind}`
  }

  canSchedule(profileId: string, kind: 'general' | 'video' | 'job', opts: { k3Verified: boolean; isBackground: boolean; isAuthenticated: boolean }): boolean {
    if (!opts.isAuthenticated) return false
    if (opts.isBackground && !opts.k3Verified) return false
    if (this.activeRunning) return false
    const key = this.keyFor(profileId, kind)
    if (this.inFlight.has(key)) return false
    const waitUntil = this.nextAllowedAt.get(key) ?? 0
    return this.now() >= waitUntil
  }

  markStarted(profileId: string, kind: 'general' | 'video' | 'job'): void {
    this.activeRunning = true
    this.inFlight.add(this.keyFor(profileId, kind))
  }

  markSuccess(profileId: string, kind: 'general' | 'video' | 'job'): void {
    const key = this.keyFor(profileId, kind)
    this.activeRunning = false
    this.inFlight.delete(key)
    this.backoffCount.delete(key)
    this.nextAllowedAt.delete(key)
  }

  markFailure(profileId: string, kind: 'general' | 'video' | 'job', serviceRetryAfterMs?: number): number {
    const key = this.keyFor(profileId, kind)
    this.activeRunning = false
    this.inFlight.delete(key)
    const count = (this.backoffCount.get(key) ?? 0) + 1
    this.backoffCount.set(key, count)
    const idx = Math.min(count - 1, BACKOFF_MINUTES.length - 1)
    const defaultDelay = BACKOFF_MINUTES[idx] * 60_000
    const delay = serviceRetryAfterMs && serviceRetryAfterMs > defaultDelay ? serviceRetryAfterMs : defaultDelay
    this.nextAllowedAt.set(key, this.now() + delay)
    return delay
  }
}
