import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, session, type Session } from 'electron'

export interface SessionManagerOptions {
  /** Direktori fisik partisi (`%LOCALAPPDATA%/Akun Muse/v2/runtime/Partitions`). */
  partitionsDir?: string
  onDownloadStart?: (profileId: string) => void
  onDownloadEnd?: (profileId: string, result: { ok: boolean; fileName: string; tempPath?: string; expectedSize: number }) => void
  canAutoDownload?: (expectedSize: number) => boolean
}

const ALLOWED_PERMISSIONS = new Set([
  'fullscreen',
  'clipboard-sanitized-write',
  'mediaKeySystem',
  'notifications'
])

/**
 * Mengelola partisi Chromium terisolasi per profil:
 * `persist:profile_<uuid>` dengan Reduced Chrome UA, pembatasan izin (AR-02, PV-02),
 * dan hook unduhan aman.
 */
export class SessionManager {
  readonly partitionsDir: string
  private readonly wiredSessions = new Set<string>()
  private readonly opts: SessionManagerOptions

  constructor(options: SessionManagerOptions = {}) {
    this.opts = options
    this.partitionsDir = options.partitionsDir ?? path.join(app.getPath('userData'), 'runtime', 'Partitions')
  }

  partitionName(profileId: string): string {
    return `persist:profile_${profileId}`
  }

  partitionDir(profileId: string): string {
    if (!/^[A-Za-z0-9_-]+$/.test(profileId)) {
      throw new Error(`ID profil tidak valid: ${profileId}`)
    }
    return path.join(this.partitionsDir, `profile_${profileId}`)
  }

  getSession(profileId: string): Session {
    const partName = this.partitionName(profileId)
    const ses = session.fromPartition(partName, { cache: true })
    this.applyCleanUserAgent(ses)
    if (!this.wiredSessions.has(partName)) {
      this.wiredSessions.add(partName)
      this.hardenSession(profileId, ses)
    }
    return ses
  }

  private hardenSession(profileId: string, ses: Session): void {
    // AR-02 & PV-02: Default-deny izin sensitif (geolocation, hid, usb, serial, idle-detection)
    ses.setPermissionRequestHandler((_wc, permission, callback) => {
      if (ALLOWED_PERMISSIONS.has(permission)) {
        callback(true)
        return
      }
      callback(false)
    })

    ses.setPermissionCheckHandler((_wc, permission) => {
      return ALLOWED_PERMISSIONS.has(permission)
    })

    ses.on('will-download', (_event, item) => {
      const expectedSize = item.getTotalBytes()
      if (this.opts.canAutoDownload && !this.opts.canAutoDownload(expectedSize)) {
        item.cancel()
        this.opts.onDownloadEnd?.(profileId, { ok: false, fileName: item.getFilename(), expectedSize })
        return
      }
      const saveTempDir = path.join(app.getPath('userData'), 'cache', 'downloads')
      const tempName = `${profileId}-${Date.now()}-${path.basename(item.getFilename())}.part`
      const tempPath = path.join(saveTempDir, tempName)
      void fs.mkdir(saveTempDir, { recursive: true }).catch(() => undefined)
      item.setSavePath(tempPath)
      this.opts.onDownloadStart?.(profileId)
      item.once('done', (_e, state) => {
        this.opts.onDownloadEnd?.(profileId, {
          ok: state === 'completed',
          fileName: item.getFilename(),
          tempPath,
          expectedSize
        })
      })
    })
  }

  applyCleanUserAgent(ses: Session): void {
    const cleanUa = buildCleanUserAgent(app.userAgentFallback || ses.getUserAgent())
    ses.setUserAgent(cleanUa)
  }

  async clearCacheOnly(profileId: string): Promise<void> {
    const ses = session.fromPartition(this.partitionName(profileId))
    await ses.clearCache()
    await ses.clearCodeCaches({}).catch(() => undefined)
  }

  /** AK-04 & AK-05: Logout menghapus data sesi login namun mempertahankan profil, alias, media, dan histori. */
  async clearStorage(profileId: string): Promise<void> {
    const ses = session.fromPartition(this.partitionName(profileId))
    const storages = [
      'cachestorage',
      'cookies',
      'filesystem',
      'indexdb',
      'localstorage',
      'serviceworkers',
      'shadercache'
    ] as const
    await ses.clearStorageData({ storages: [...storages] }).catch(() => undefined)
    await ses.clearCache().catch(() => undefined)
    await ses.clearAuthCache().catch(() => undefined)
  }

  async purgeStalePartitions(keepProfileIds: Iterable<string>): Promise<void> {
    const keep = new Set(keepProfileIds)
    const entries = await fs.readdir(this.partitionsDir, { withFileTypes: true }).catch(() => [])
    for (const entry of entries) {
      if (!entry.isDirectory() || !entry.name.startsWith('profile_')) continue
      const rest = entry.name.slice('profile_'.length)
      const id = rest.split('.')[0]
      const stale = entry.name.includes('.deleting-') || !keep.has(id)
      if (stale) {
        await fs
          .rm(path.join(this.partitionsDir, entry.name), { recursive: true, force: true, maxRetries: 3 })
          .catch(() => undefined)
      }
    }
  }

  async purgePartitionOnDelete(profileId: string): Promise<void> {
    const dir = this.partitionDir(profileId)
    const trash = `${dir}.deleting-${Date.now()}`
    try {
      await fs.rename(dir, trash)
      void this.removeDirWithRetries(trash, 8, 500)
      return
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code
      if (code === 'ENOENT') return
    }
    await this.removeDirRecursive(dir)
    void this.removeDirWithRetries(dir, 6, 1500)
  }

  private async removeDirWithRetries(dir: string, maxAttempts: number, baseDelayMs: number): Promise<void> {
    let delay = baseDelayMs
    for (let attempt = 0; attempt <= maxAttempts; attempt++) {
      await this.removeDirRecursive(dir)
      const left = await fs.readdir(dir).catch(() => null)
      if (left === null) return
      if (attempt === maxAttempts) return
      await new Promise((r) => setTimeout(r, delay))
      delay = Math.min(delay * 2, 30_000)
    }
  }

  private async removeDirRecursive(dir: string): Promise<void> {
    const walk = async (current: string): Promise<void> => {
      const entries = await fs.readdir(current, { withFileTypes: true }).catch(() => [])
      for (const entry of entries) {
        const full = path.join(current, entry.name)
        if (entry.isDirectory()) {
          await walk(full)
          await fs.rmdir(full).catch(() => undefined)
        } else {
          await fs.rm(full, { force: true }).catch(() => undefined)
        }
      }
    }
    await walk(dir)
    await fs.rmdir(dir).catch(() => undefined)
  }
}

/**
 * Standar Chrome Reduced User-Agent (Chrome 110+):
 * Membekukan 3 segmen belakang versi menjadi `0.0.0` (mis. `Chrome/156.0.0.0`),
 * menghapus token `Electron/x.y.z` dan nama aplikasi agar konsisten dengan Chrome desktop asli.
 */
export function buildCleanUserAgent(rawUa: string): string {
  const majorMatch = rawUa.match(/Chrome\/(\d+)/)
  const major = majorMatch ? majorMatch[1] : (process.versions.chrome?.split('.')[0] ?? '120')
  const platform = rawUa.match(/\(([^)]+)\)/)?.[1] ?? 'Windows NT 10.0; Win64; x64'
  return `Mozilla/5.0 (${platform}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${major}.0.0.0 Safari/537.36`
}
