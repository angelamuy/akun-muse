import { promises as fs } from 'node:fs'
import os from 'node:os'
import {
  CPU_PRESSURED_PCT,
  CPU_RECOVERY_PCT,
  GIB,
  MIN_FREE_DISK_BYTES,
  RAM_CRITICAL_GIB,
  RAM_PRESSURED_GIB,
  RAM_RECOVERY_GIB,
  RECOVERY_STABLE_SECONDS,
  RESOURCE_SAMPLE_MS
} from '../../shared/constants'
import type { PressureLevel, ResourceMetrics } from '../../shared/types'

export interface PressureStateMachine {
  pressure: PressureLevel
  highCpuConsecutive: number
  recoverySinceUtc: number | null
}

export function createPressureState(): PressureStateMachine {
  return { pressure: 'normal', highCpuConsecutive: 0, recoverySinceUtc: null }
}

export function evaluatePressureStep(
  state: PressureStateMachine,
  sample: {
    freeRamGiB: number
    cpuPct: number
    osMemoryCritical?: boolean
    nowUtc: number
  }
): PressureStateMachine {
  const next: PressureStateMachine = { ...state }
  if (sample.cpuPct >= CPU_PRESSURED_PCT) next.highCpuConsecutive++
  else next.highCpuConsecutive = 0

  const isCritical = sample.freeRamGiB < RAM_CRITICAL_GIB || Boolean(sample.osMemoryCritical)
  const isPressured = sample.freeRamGiB < RAM_PRESSURED_GIB || next.highCpuConsecutive >= 2

  if (isCritical) {
    next.pressure = 'critical'
    next.recoverySinceUtc = null
    return next
  }

  if (isPressured) {
    next.pressure = 'pressured'
    next.recoverySinceUtc = null
    return next
  }

  if (next.pressure === 'normal') {
    next.recoverySinceUtc = null
    return next
  }

  if (sample.freeRamGiB >= RAM_RECOVERY_GIB && sample.cpuPct < CPU_RECOVERY_PCT) {
    if (next.recoverySinceUtc === null) {
      next.recoverySinceUtc = sample.nowUtc
      next.pressure = 'pressured'
      return next
    }
    if (sample.nowUtc - next.recoverySinceUtc >= RECOVERY_STABLE_SECONDS * 1000) {
      next.pressure = 'normal'
      next.recoverySinceUtc = null
      return next
    }
    next.pressure = 'pressured'
    return next
  }

  next.recoverySinceUtc = null
  next.pressure = 'pressured'
  return next
}

export function canOpenAdditionalPage(metrics: {
  pressure: PressureLevel
  systemFreeRamGiB: number
  estimatedPageCostMB: number | null
}): { allowed: boolean; reason?: string } {
  if (metrics.pressure === 'critical') {
    return { allowed: false, reason: 'Memori sistem kritis (< 0,75 GiB tersedia).' }
  }
  if (metrics.pressure === 'pressured') {
    return { allowed: false, reason: 'Sistem sedang tertekan (RAM rendah atau CPU tinggi).' }
  }
  if (metrics.estimatedPageCostMB === null) {
    return { allowed: true }
  }
  const projectedFreeGiB = metrics.systemFreeRamGiB - (metrics.estimatedPageCostMB * 1_000_000) / GIB
  if (projectedFreeGiB < RAM_PRESSURED_GIB) {
    return {
      allowed: false,
      reason: `Sisa RAM setelah membuka halaman baru diperkirakan ${projectedFreeGiB.toFixed(2)} GiB (< 1,25 GiB).`
    }
  }
  return { allowed: true }
}

export interface ResourceMonitorDeps {
  dataRoot: string
  getAppMetrics: () => Array<{ memory: { workingSetSize: number }; cpu: { percentCPUUsage: number } }>
  getLiveCounts: () => { live: number; protected: number }
  isOnline: () => boolean
  onCriticalPressure: () => void
  onUpdate: (metrics: ResourceMetrics) => void
  estimatedPageCostMB?: number | null
}

export class ResourceMonitor {
  private timer: NodeJS.Timeout | null = null
  private state: PressureStateMachine = createPressureState()
  private lastCpuTimes: Array<{ idle: number; total: number }> | null = null
  private metrics: ResourceMetrics
  private readonly deps: ResourceMonitorDeps

  constructor(deps: ResourceMonitorDeps) {
    this.deps = deps
    this.metrics = {
      pressure: 'normal',
      systemFreeRamGiB: 0,
      systemTotalRamGiB: os.totalmem() / GIB,
      systemCpuPct: 0,
      appRamMB: 0,
      appCpuPct: 0,
      diskFreeBytes: null,
      diskWarningActive: false,
      online: deps.isOnline(),
      sampledAtUtc: Date.now(),
      estimatedPageCostMB: deps.estimatedPageCostMB ?? 220,
      livePageCount: 0,
      protectedPageCount: 0
    }
  }

  getMetrics(): ResourceMetrics {
    return this.metrics
  }

  start(): void {
    if (this.timer) return
    void this.sample()
    this.timer = setInterval(() => void this.sample(), RESOURCE_SAMPLE_MS)
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }

  private computeSystemCpuPct(): number {
    const cpus = os.cpus()
    const current = cpus.map((c) => {
      const t = c.times
      const total = t.user + t.nice + t.sys + t.idle + t.irq
      return { idle: t.idle, total }
    })
    if (!this.lastCpuTimes || this.lastCpuTimes.length !== current.length) {
      this.lastCpuTimes = current
      return 0
    }
    let idleDelta = 0
    let totalDelta = 0
    for (let i = 0; i < current.length; i++) {
      idleDelta += current[i].idle - this.lastCpuTimes[i].idle
      totalDelta += current[i].total - this.lastCpuTimes[i].total
    }
    this.lastCpuTimes = current
    if (totalDelta <= 0) return 0
    return Math.round(((totalDelta - idleDelta) / totalDelta) * 1000) / 10
  }

  async sample(): Promise<ResourceMetrics> {
    const nowUtc = Date.now()
    const sysMem = typeof process.getSystemMemoryInfo === 'function' ? process.getSystemMemoryInfo() : null
    const freeBytes = sysMem ? sysMem.free * 1024 : os.freemem()
    const totalBytes = sysMem ? sysMem.total * 1024 : os.totalmem()
    const freeRamGiB = freeBytes / GIB
    const totalRamGiB = totalBytes / GIB
    const systemCpuPct = this.computeSystemCpuPct()

    const appProcs = this.deps.getAppMetrics()
    const appRamMB = Math.round(appProcs.reduce((sum, p) => sum + p.memory.workingSetSize, 0) / 1024)
    const logicalCpus = Math.max(1, os.cpus().length)
    const appCpuPct =
      Math.round((appProcs.reduce((sum, p) => sum + (p.cpu?.percentCPUUsage ?? 0), 0) / logicalCpus) * 10) / 10

    let diskFreeBytes: number | null = this.metrics.diskFreeBytes
    try {
      const stat = await fs.statfs(this.deps.dataRoot)
      diskFreeBytes = stat.bavail * stat.bsize
    } catch {
      diskFreeBytes = null
    }

    this.state = evaluatePressureStep(this.state, {
      freeRamGiB,
      cpuPct: systemCpuPct,
      nowUtc
    })

    if (this.state.pressure === 'critical') {
      this.deps.onCriticalPressure()
    }

    const counts = this.deps.getLiveCounts()
    this.metrics = {
      pressure: this.state.pressure,
      systemFreeRamGiB: Math.round(freeRamGiB * 100) / 100,
      systemTotalRamGiB: Math.round(totalRamGiB * 100) / 100,
      systemCpuPct,
      appRamMB,
      appCpuPct,
      diskFreeBytes,
      diskWarningActive: diskFreeBytes !== null && diskFreeBytes < MIN_FREE_DISK_BYTES,
      online: this.deps.isOnline(),
      sampledAtUtc: nowUtc,
      estimatedPageCostMB: this.deps.estimatedPageCostMB ?? 220,
      livePageCount: counts.live,
      protectedPageCount: counts.protected
    }

    this.deps.onUpdate(this.metrics)
    return this.metrics
  }
}
