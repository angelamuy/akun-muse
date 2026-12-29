import { createHash, randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { MIN_FREE_DISK_BYTES } from '../../shared/constants'
import type { AssetKind, MediaItem, MediaKind } from '../../shared/types'
import type { AppDatabase } from '../db/database'

async function hashFileSha256(filePath: string): Promise<string> {
  const buf = await fs.readFile(filePath)
  return createHash('sha256').update(buf).digest('hex')
}

function sanitizeFileName(name: string): string {
  return name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim() || 'file'
}

export function classifyMediaKind(fileNameOrMime: string): MediaKind {
  const s = fileNameOrMime.toLowerCase()
  if (s.startsWith('video/') || /\.(mp4|webm|mov|mkv|m4v)$/.test(s)) return 'video'
  if (s.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|avif)$/.test(s)) return 'image'
  if (s.startsWith('audio/') || /\.(mp3|wav|m4a|ogg|flac|aac)$/.test(s)) return 'audio'
  return 'other'
}

function guessMime(fileName: string): string | null {
  const ext = path.extname(fileName).toLowerCase()
  const map: Record<string, string> = {
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
    '.mov': 'video/quicktime',
    '.m4v': 'video/mp4',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.mp3': 'audio/mpeg',
    '.wav': 'audio/wav',
    '.m4a': 'audio/mp4',
    '.ogg': 'audio/ogg'
  }
  return map[ext] ?? null
}

export class MediaManager {
  private mediaDir: string
  private readonly db: AppDatabase

  constructor(db: AppDatabase, mediaDir: string) {
    this.db = db
    this.mediaDir = mediaDir
  }

  getMediaRoot(): string {
    return this.mediaDir
  }

  setMediaRoot(newDir: string): void {
    this.mediaDir = newDir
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

  async pickCollisionFreePath(targetDir: string, baseFileName: string): Promise<string> {
    const clean = sanitizeFileName(baseFileName)
    const ext = path.extname(clean)
    const stem = clean.slice(0, clean.length - ext.length)
    let candidate = path.join(targetDir, clean)
    let counter = 2
    while (existsSync(candidate)) {
      candidate = path.join(targetDir, `${stem} (${counter})${ext}`)
      counter++
    }
    return candidate
  }

  private async ensureSpace(expectedSize: number): Promise<{ ok: boolean; reason?: string }> {
    const free = await this.getFreeSpaceBytes()
    if (free !== null && free - Math.max(0, expectedSize) < MIN_FREE_DISK_BYTES) {
      return {
        ok: false,
        reason: `Ruang disk tidak cukup (${Math.round(free / (1024 * 1024))} MB bebas, minimal 256 MB).`
      }
    }
    return { ok: true }
  }

  async importFileAtomic(
    sourcePath: string,
    opts: {
      profileId?: string | null
      shotId?: string | null
      assetKind: AssetKind
      displayName?: string
    }
  ): Promise<{ ok: boolean; item?: MediaItem; deduplicated?: boolean; reason?: string }> {
    if (!existsSync(sourcePath)) {
      return { ok: false, reason: 'File sumber tidak ditemukan.' }
    }
    const stat = await fs.stat(sourcePath)
    if (!stat.isFile()) {
      return { ok: false, reason: 'Path bukan berkas reguler.' }
    }

    const space = await this.ensureSpace(stat.size)
    if (!space.ok) return { ok: false, reason: space.reason }

    const sha256 = await hashFileSha256(sourcePath)
    const dup = this.db.findMediaByHash(sha256)
    if (dup && existsSync(this.resolveFullPath(dup.relativePath))) {
      return { ok: true, item: { ...dup, existsOnDisk: true }, deduplicated: true }
    }

    const folder = opts.assetKind === 'reference' ? 'references' : 'outputs'
    const targetDir = path.join(this.mediaDir, folder)
    await fs.mkdir(targetDir, { recursive: true })
    const origName = opts.displayName || path.basename(sourcePath)
    const destPath = await this.pickCollisionFreePath(targetDir, origName)
    const tmpPath = `${destPath}.tmp-${randomUUID().slice(0, 8)}`

    try {
      await fs.copyFile(sourcePath, tmpPath)
      await fs.rename(tmpPath, destPath)
    } catch (err) {
      await fs.rm(tmpPath, { force: true }).catch(() => undefined)
      return { ok: false, reason: err instanceof Error ? err.message : 'Gagal menyalin file' }
    }

    const relativePath = path.relative(this.mediaDir, destPath)
    const mimeType = guessMime(origName)
    const item = this.db.insertMedia({
      profileId: opts.profileId ?? null,
      shotId: opts.shotId ?? null,
      assetKind: opts.assetKind,
      mediaKind: classifyMediaKind(mimeType || origName),
      detachedFromAlias: null,
      relativePath,
      originalName: origName,
      mimeType,
      sizeBytes: stat.size,
      sha256,
      downloadState: 'saved_local'
    })
    return { ok: true, item: { ...item, existsOnDisk: true }, deduplicated: false }
  }

  async finalizeDownloadedFile(
    tempPath: string,
    originalFileName: string,
    profileId: string,
    shotId: string | null = null,
    expectedSize = 0
  ): Promise<{ ok: boolean; item?: MediaItem; reason?: string }> {
    if (!existsSync(tempPath)) return { ok: false, reason: 'File sementara unduhan tidak ditemukan.' }
    const space = await this.ensureSpace(expectedSize)
    if (!space.ok) {
      await fs.rm(tempPath, { force: true }).catch(() => undefined)
      return { ok: false, reason: space.reason }
    }

    const res = await this.importFileAtomic(tempPath, {
      profileId,
      shotId,
      assetKind: 'output',
      displayName: originalFileName
    })
    await fs.rm(tempPath, { force: true }).catch(() => undefined)
    return res
  }

  async deleteMedia(mediaId: string): Promise<boolean> {
    const removed = this.db.deleteMediaRecord(mediaId)
    if (!removed) return false
    const full = this.resolveFullPath(removed.relativePath)
    if (existsSync(full)) {
      await fs.rm(full, { force: true }).catch(() => undefined)
    }
    return true
  }
}
