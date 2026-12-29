import { createHash } from 'node:crypto'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { APP_VERSION, LOG_RETENTION_DAYS } from '../../shared/constants'

export interface DiagnosticPreview {
  lines: string[]
  fileCount: number
  path: string
}

export interface DiagnosticEntry {
  ts: string
  version: string
  code: string
  durationMs?: number
  maskedProfileId?: string
}

/**
 * PV-03: Logger diagnostik tersaring.
 * Hanya menyimpan waktu, versi, kode kejadian, durasi, dan ID profil yang disamarkan.
 * Dilarang menyimpan prompt, jawaban, nama akun, jalur lengkap, URL privat, atau kredensial.
 */
export class SanitizedLogger {
  readonly logsDir: string
  private readonly now: () => number

  constructor(logsDir: string, now: () => number = () => Date.now()) {
    this.logsDir = logsDir
    this.now = now
  }

  private maskId(id?: string): string | undefined {
    if (!id) return undefined
    return createHash('sha256').update(id).digest('hex').slice(0, 8)
  }

  private fileForDay(tsMs: number): string {
    const day = new Date(tsMs).toISOString().slice(0, 10)
    return path.join(this.logsDir, `diag-${day}.jsonl`)
  }

  async log(code: string, opts?: { durationMs?: number; profileId?: string }): Promise<void> {
    // Hanya izinkan kode aman (alfanumerik, titik, garis bawah, strip)
    const safeCode = code.replace(/[^A-Za-z0-9._:-]/g, '_').slice(0, 64)
    const tsMs = this.now()
    const entry: DiagnosticEntry = {
      ts: new Date(tsMs).toISOString(),
      version: APP_VERSION,
      code: safeCode
    }
    if (opts?.durationMs !== undefined && Number.isFinite(opts.durationMs)) {
      entry.durationMs = Math.max(0, Math.round(opts.durationMs))
    }
    if (opts?.profileId) {
      entry.maskedProfileId = this.maskId(opts.profileId)
    }
    await fs.mkdir(this.logsDir, { recursive: true }).catch(() => undefined)
    await fs.appendFile(this.fileForDay(tsMs), JSON.stringify(entry) + '\n', 'utf8').catch(() => undefined)
  }

  async pruneOldLogs(): Promise<number> {
    const entries = await fs.readdir(this.logsDir, { withFileTypes: true }).catch(() => [])
    const cutoffMs = this.now() - LOG_RETENTION_DAYS * 24 * 60 * 60_000
    let removed = 0
    for (const e of entries) {
      if (!e.isFile() || !e.name.startsWith('diag-') || !e.name.endsWith('.jsonl')) continue
      const match = e.name.match(/^diag-(\d{4}-\d{2}-\d{2})\.jsonl$/)
      if (!match) continue
      const fileDayMs = Date.parse(`${match[1]}T00:00:00.000Z`)
      if (Number.isFinite(fileDayMs) && fileDayMs < cutoffMs) {
        await fs.rm(path.join(this.logsDir, e.name), { force: true }).catch(() => undefined)
        removed++
      }
    }
    return removed
  }

  async preview(maxLines = 200): Promise<DiagnosticPreview> {
    const entries = await fs.readdir(this.logsDir, { withFileTypes: true }).catch(() => [])
    const files = entries
      .filter((e) => e.isFile() && e.name.startsWith('diag-') && e.name.endsWith('.jsonl'))
      .map((e) => e.name)
      .sort()
      .reverse()
    const lines: string[] = []
    for (const f of files) {
      const content = await fs.readFile(path.join(this.logsDir, f), 'utf8').catch(() => '')
      const parts = content.split('\n').filter(Boolean).reverse()
      for (const line of parts) {
        lines.push(line)
        if (lines.length >= maxLines) break
      }
      if (lines.length >= maxLines) break
    }
    return {
      lines,
      fileCount: files.length,
      path: this.logsDir
    }
  }

  async exportToFile(destFile: string): Promise<void> {
    const prev = await this.preview(5000)
    const header = JSON.stringify({
      exportedAt: new Date(this.now()).toISOString(),
      version: APP_VERSION,
      note: 'Log tersaring — tidak berisi prompt, jawaban, nama akun, jalur lengkap, atau kredensial.'
    })
    await fs.writeFile(destFile, [header, ...prev.lines.reverse()].join('\n') + '\n', 'utf8')
  }
}
