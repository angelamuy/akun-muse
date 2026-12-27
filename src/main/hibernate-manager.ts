import { HIBERNATE_TICK_MS } from '../shared/constants'

export interface LruDecision {
  /** Profil yang harus ditidurkan agar jumlah view hidup ≤ batas. */
  toHibernate: string[]
}

/**
 * Logika murni LRU Active Pool Cap:
 * Jika jumlah view hidup melebihi `maxActiveViews`, tidurkan view tidak aktif
 * yang paling lama tidak dibuka sampai jumlahnya ≤ batas.
 *
 * @param liveIds   semua ID profil yang view-nya hidup di memori
 * @param activeId  ID profil yang sedang tampil (tidak boleh ditidurkan)
 * @param lastActiveAt  peta ID → waktu terakhir diaktifkan (ms)
 * @param maxActiveViews batas view hidup serentak
 */
export function computeLruEvictions(
  liveIds: string[],
  activeId: string | null,
  lastActiveAt: Record<string, number>,
  maxActiveViews: number
): string[] {
  const excess = liveIds.length - maxActiveViews
  if (excess <= 0) return []
  return liveIds
    .filter((id) => id !== activeId)
    .sort((a, b) => (lastActiveAt[a] ?? 0) - (lastActiveAt[b] ?? 0))
    .slice(0, excess)
}

/**
 * Logika murni Auto-Hibernate:
 * Kembalikan ID view tidak aktif yang diam melebihi `timeoutMs`.
 */
export function computeIdleEvictions(
  liveIds: string[],
  activeId: string | null,
  lastActiveAt: Record<string, number>,
  now: number,
  timeoutMs: number
): string[] {
  if (timeoutMs <= 0) return []
  return liveIds.filter((id) => id !== activeId && now - (lastActiveAt[id] ?? 0) >= timeoutMs)
}

export interface HibernateManagerDeps {
  /** ID view hidup yang tidak aktif, terurut dari yang paling lama diam. */
  getInactiveLiveIds: () => string[]
  getLiveIds: () => string[]
  getActiveId: () => string | null
  getLastActiveAt: () => Record<string, number>
  getTimeoutMs: () => number
  getMaxActiveViews: () => number
  hibernate: (profileId: string) => boolean
  now?: () => number
}

/**
 * Timer auto-hibernate di Main Process (berjalan setiap 60 detik) + penegakan
 * LRU Active Pool Cap setelah aktivasi profil.
 */
export class HibernateManager {
  private timer: NodeJS.Timeout | null = null
  private readonly deps: HibernateManagerDeps
  private readonly now: () => number

  constructor(deps: HibernateManagerDeps) {
    this.deps = deps
    this.now = deps.now ?? (() => Date.now())
  }

  start(): void {
    if (this.timer) return
    this.timer = setInterval(() => this.tick(), HIBERNATE_TICK_MS)
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }

  /** Satu putaran pemeriksaan auto-hibernate. Mengembalikan jumlah yang ditidurkan. */
  tick(): number {
    const ids = computeIdleEvictions(
      this.deps.getLiveIds(),
      this.deps.getActiveId(),
      this.deps.getLastActiveAt(),
      this.now(),
      this.deps.getTimeoutMs()
    )
    let count = 0
    for (const id of ids) if (this.deps.hibernate(id)) count++
    return count
  }

  /** Terapkan LRU cap setelah profil diaktifkan. Mengembalikan jumlah yang ditidurkan. */
  enforceCap(): number {
    const ids = computeLruEvictions(
      this.deps.getLiveIds(),
      this.deps.getActiveId(),
      this.deps.getLastActiveAt(),
      this.deps.getMaxActiveViews()
    )
    let count = 0
    for (const id of ids) if (this.deps.hibernate(id)) count++
    return count
  }
}
