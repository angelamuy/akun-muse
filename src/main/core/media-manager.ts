import { createHash, randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { DISK_WARN_BYTES } from '../../shared/constants'
import type { MediaItem } from '../../shared/types'
import type { AppDatabase } from '../db/database'

async function hashFileSha256(filePath: string): Promise<string> {
  const buf = await fs.readFile(filePath)
  return createHash('sha256').update(buf).digest('hex')
}

function sanitizeFileName(name: string): string {
  return name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim() || 'file'
}

export class MediaManager {
  private readonly mediaDir: string
  private readonly db: AppDatabase

  constructor(db: AppDatabase, mediaDir: string) {
    this.db = db
    this.mediaDir = mediaDir
  }

  getMediaRoot(): string {
    return this.mediaDir
  }

  resolveFullPath(relativePath: string): string {
    if (path.isAbsolute(relativePath)) return relativePath
    return path.join(this.mediaDir, relativePath)
  }

  listWithDiskStatus(): MediaItem[] {
    return this.db.listMedia().map((m) => ({
      ...m,
      existsOnDisk: existsSync(this.resolveFullPath(m.relativePath))
    }))
  }

  async getFreeSpaceBytes(dir = this.mediaDir): Promise<number | null> {
    try {
      await fs.mkdir(dir, { recursive: true })
      const st = await fs.statfs(dir)
      return st.bavail * st.bsize
    } catch {
      return null
    }
  }

  /**
   * MD-01 & MD-02: Pastikan tidak menimpa file yang sudah ada pada benturan nama.
   */
  async pickCollisionFreePath(targetDir: string, baseFileName: string): Promise<string> {
    const clean = sanitizeFileName(baseFileName)
    const ext = path.extname(clean)
    const stem = clean.slice(0, clean.length - ext.length)
    let candidate = path.join(targetDir, clean)
    let i = 2
    while (existsSync(candidate)) {
      candidate = path.join(targetDir, `${stem} (${i})${ext}`)
      i++
    }
    return candidate
  }

  /**
   * MD-01 & MD-02: Impor berkas lokal ke koleksi profil secara atomik.
   * - Tolak salinan otomatis baru jika ruang kosong saat ini atau proyeksi < 15 GB.
   * - Cek deduplikasi SHA-256 per profil (tidak mengandalkan nama berkas).
   * - Tidak menghapus berkas sumber luar.
   */
  async importLocalFile(
    sourcePath: string,
    profileId: string | null,
    opts?: { jobId?: string | null; bypassDiskGuard?: boolean; freeSpaceOverrideBytes?: number | null }
  ): Promise<{ item: MediaItem; reused: boolean }> {
    const stat = await fs.stat(sourcePath)
    const freeBytes =
      opts?.freeSpaceOverrideBytes !== undefined ? opts.freeSpaceOverrideBytes : await this.getFreeSpaceBytes()
    if (!opts?.bypassDiskGuard && freeBytes !== null && freeBytes - stat.size < DISK_WARN_BYTES) {
      throw new Error('Ruang kosong volume data di bawah 15 GB. Penyalinan otomatis ditunda untuk melindungi penyimpanan.')
    }

    const sha256 = await hashFileSha256(sourcePath)
    const existing = this.db.findMediaByHashInProfile(profileId, sha256)
    if (existing && existsSync(this.resolveFullPath(existing.relativePath))) {
      return { item: { ...existing, existsOnDisk: true }, reused: true }
    }

    const subFolder = profileId ?? 'detached'
    const targetDir = path.join(this.mediaDir, subFolder)
    await fs.mkdir(targetDir, { recursive: true })
    const originalName = path.basename(sourcePath)
    const finalPath = await this.pickCollisionFreePath(targetDir, originalName)
    const tmpPath = `${finalPath}.part-${randomUUID().slice(0, 6)}`

    await fs.copyFile(sourcePath, tmpPath)
    const copiedStat = await fs.stat(tmpPath)
    if (copiedStat.size !== stat.size) {
      await fs.rm(tmpPath, { force: true }).catch(() => undefined)
      throw new Error('Verifikasi ukuran berkas gagal setelah menyalin')
    }
    await fs.rename(tmpPath, finalPath)

    const relativePath = path.relative(this.mediaDir, finalPath)
    const item = this.db.insertMedia({
      id: randomUUID(),
      profileId,
      detachedFromAlias: null,
      jobId: opts?.jobId ?? null,
      relativePath,
      originalName,
      mimeType: null,
      sizeBytes: copiedStat.size,
      sha256,
      downloadState: 'saved_local',
      createdAtUtc: Date.now()
    })
    return { item: { ...item, existsOnDisk: true }, reused: false }
  }

  /**
   * Finalisasi file unduhan parsial (.part) secara atomik tanpa menimpa hasil lama.
   */
  async finalizeDownloadedFile(
    tempFilePath: string,
    finalBaseName: string,
    profileId: string,
    expectedSize: number,
    jobId?: string | null
  ): Promise<MediaItem> {
    const stat = await fs.stat(tempFilePath)
    if (expectedSize > 0 && stat.size !== expectedSize) {
      throw new Error('Unduhan belum lengkap (ukuran tidak cocok)')
    }
    const sha256 = await hashFileSha256(tempFilePath)
    const existing = this.db.findMediaByHashInProfile(profileId, sha256)
    if (existing && existsSync(this.resolveFullPath(existing.relativePath))) {
      await fs.rm(tempFilePath, { force: true }).catch(() => undefined)
      return { ...existing, existsOnDisk: true }
    }

    const targetDir = path.join(this.mediaDir, profileId)
    await fs.mkdir(targetDir, { recursive: true })
    const finalPath = await this.pickCollisionFreePath(targetDir, finalBaseName)
    await fs.rename(tempFilePath, finalPath)
    const relativePath = path.relative(this.mediaDir, finalPath)
    const item = this.db.insertMedia({
      id: randomUUID(),
      profileId,
      detachedFromAlias: null,
      jobId: jobId ?? null,
      relativePath,
      originalName: sanitizeFileName(finalBaseName),
      mimeType: null,
      sizeBytes: stat.size,
      sha256,
      downloadState: 'saved_local',
      createdAtUtc: Date.now()
    })
    return { ...item, existsOnDisk: true }
  }

  async relinkMedia(mediaId: string, newFullPath: string): Promise<MediaItem | null> {
    const stat = await fs.stat(newFullPath)
    const relativePath = newFullPath.startsWith(this.mediaDir)
      ? path.relative(this.mediaDir, newFullPath)
      : newFullPath
    this.db.updateMediaPath(mediaId, relativePath, stat.size)
    return this.listWithDiskStatus().find((m) => m.id === mediaId) ?? null
  }

  async deleteMedia(mediaId: string): Promise<void> {
    const rec = this.db.deleteMediaRecord(mediaId)
    if (!rec) return
    const full = this.resolveFullPath(rec.relativePath)
    // Hanya hapus berkas di dalam koleksi lokal aplikasi (jangan hapus sumber luar)
    if (full.startsWith(this.mediaDir)) {
      await fs.rm(full, { force: true }).catch(() => undefined)
    }
  }
}
