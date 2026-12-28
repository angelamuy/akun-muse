import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, session, type Session } from 'electron'

export interface SessionManagerOptions {
  /** Direktori fisik partisi (default: <userData>/Partitions). */
  partitionsDir?: string
}

/**
 * Mengelola partisi Chromium terisolasi per profil:
 * `persist:profile_<uuid>` → data fisik di `<userData>/Partitions/profile_<uuid>`.
 */
export class SessionManager {
  readonly partitionsDir: string

  constructor(options: SessionManagerOptions = {}) {
    this.partitionsDir = options.partitionsDir ?? path.join(app.getPath('userData'), 'Partitions')
  }

  partitionName(profileId: string): string {
    return `persist:profile_${profileId}`
  }

  /** Direktori fisik partisi. Hanya ID aman (UUID) yang diterima. */
  partitionDir(profileId: string): string {
    if (!/^[A-Za-z0-9_-]+$/.test(profileId)) {
      throw new Error(`ID profil tidak valid: ${profileId}`)
    }
    return path.join(this.partitionsDir, `profile_${profileId}`)
  }

  /** Ambil (atau buat) sesi terisolasi untuk profil. */
  getSession(profileId: string): Session {
    const ses = session.fromPartition(this.partitionName(profileId), { cache: true })
    this.applyCleanUserAgent(ses)
    return ses
  }

  /**
   * Identitas browser bersih: hapus token `Electron/x.y.z` dan nama aplikasi
   * dari User-Agent agar formatnya persis Chrome desktop sesuai versi Chromium.
   */
  applyCleanUserAgent(ses: Session): void {
    const cleanUa = buildCleanUserAgent(app.userAgentFallback || ses.getUserAgent())
    ses.setUserAgent(cleanUa)
  }

  /** Hapus cache saja (tanpa logout). */
  async clearCacheOnly(profileId: string): Promise<void> {
    const ses = session.fromPartition(this.partitionName(profileId))
    await ses.clearCache()
    // Bersihkan cache HTTP juga (tetap tidak menyentuh cookie/localStorage).
    await ses.clearCodeCaches({}).catch(() => undefined)
  }

  /** Hapus total data sesi (storage + cache) sebelum partisi fisik dihapus. */
  async clearStorage(profileId: string): Promise<void> {
    const ses = session.fromPartition(this.partitionName(profileId))
    // Hapus semua kategori storage. `clearStorageData()` tanpa opsi kadang
    // menyisakan cache HTTP, jadi hapus per-kategori secara eksplisit.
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

  /** Hapus direktori partisi fisik dari disk. */
  async purgePartition(profileId: string): Promise<void> {
    const dir = this.partitionDir(profileId)
    await this.removeDirRecursive(dir)
  }

  /**
   * Sapu partisi yatim saat startup (sebelum sesi/partisi apa pun dibuat).
   * Chromium memegang handle file partisi selama sesi hidup, sehingga
   * penghapusan saat aplikasi berjalan bisa tertahan (EPERM di Windows).
   * Di sini semua handle sudah lepas, jadi partisi yang profilnya sudah tidak
   * ada di workspace (dan sisa folder `.deleting-*`) bisa dihapus bersih.
   */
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

  /**
   * Hapus partisi saat profil dihapus (dipakai alur delete).
   * Bila memungkinkan, rename ke folder `.deleting-*` agar direktori profil
   * langsung hilang dari daftar partisi, lalu hapus di latar belakang.
   * Bila rename gagal (EPERM/EBUSY di Windows karena sesi Chromium masih
   * memegang direktori), hapus per-file yang tidak terkunci sekarang dan
   * jadwalkan ulang sisanya di latar belakang tanpa menahan IPC delete.
   * Sisa yang tetap terkunci disapu oleh `purgeStalePartitions` saat
   * aplikasi dibuka berikutnya (sebelum sesi apa pun dibuat).
   */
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

    // Satu sapuan cepat untuk file yang tidak terkunci, sisanya dijadwalkan
    // ulang di latar belakang (jeda bertambah, berhenti saat direktori hilang).
    await this.removeDirRecursive(dir)
    void this.removeDirWithRetries(dir, 6, 1500)
  }

  /** Hapus direktori dengan percobaan ulang di latar belakang; berhenti bila sudah hilang. */
  private async removeDirWithRetries(dir: string, maxAttempts: number, baseDelayMs: number): Promise<void> {
    let delay = baseDelayMs
    for (let attempt = 0; attempt <= maxAttempts; attempt++) {
      await this.removeDirRecursive(dir)
      const left = await fs.readdir(dir).catch(() => null)
      if (left === null) return // direktori sudah terhapus total
      if (attempt === maxAttempts) return
      await new Promise((r) => setTimeout(r, delay))
      delay = Math.min(delay * 2, 30_000)
    }
  }

  /** Hapus semua file/direktori yang bisa dihapus di dalam `dir` (abaikan yang terkunci). */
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
 * Ubah UA bawaan Electron menjadi UA Chrome desktop murni:
 *   "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) AkunMuse/1.0.0 Chrome/140.0.0.0 Electron/45.8.2 Safari/537.36"
 *   → "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36"
 */
export function buildCleanUserAgent(rawUa: string): string {
  const chromeToken = rawUa.match(/Chrome\/[\d.]+/)
  const chromeVersion = chromeToken ? chromeToken[0] : `Chrome/${process.versions.chrome ?? '120.0.0.0'}`
  const platform = rawUa.match(/\(([^)]+)\)/)?.[1] ?? 'Windows NT 10.0; Win64; x64'
  return `Mozilla/5.0 (${platform}) AppleWebKit/537.36 (KHTML, like Gecko) ${chromeVersion} Safari/537.36`
}
