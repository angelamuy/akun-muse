import { promises as fs } from 'node:fs'
import path from 'node:path'
import { createDefaultWorkspace, parseWorkspace, workspaceSchema } from '../shared/schemas'
import type { WorkspaceData } from '../shared/types'

export interface StoreManagerOptions {
  /** Direktori tempat workspace-data.json disimpan (biasanya app.getPath('userData')). */
  dir: string
  fileName?: string
  /** Override jam untuk pengujian. */
  now?: () => number
}

export interface LoadResult {
  data: WorkspaceData
  /** true jika file korup ditemukan dan data awal baru dibuat. */
  recovered: boolean
  /** Lokasi salinan file korup (jika ada). */
  corruptBackupPath?: string
}

/**
 * Penyimpanan JSON terstruktur dengan Atomic Write:
 * tulis ke `<file>.tmp` → fsync → rename ke `<file>`.
 * Tidak ada dependensi native (tanpa SQLite / node-gyp).
 */
export class StoreManager {
  readonly filePath: string
  readonly tmpPath: string
  private readonly dir: string
  private readonly now: () => number
  private data: WorkspaceData
  private writeChain: Promise<void> = Promise.resolve()
  /** Dipanggil setiap data di memori berubah (mis. untuk sinkron tema). */
  onChange: ((data: WorkspaceData) => void) | null = null

  constructor(options: StoreManagerOptions) {
    this.dir = options.dir
    this.filePath = path.join(options.dir, options.fileName ?? 'workspace-data.json')
    this.tmpPath = `${this.filePath}.tmp`
    this.now = options.now ?? (() => Date.now())
    this.data = createDefaultWorkspace()
  }

  /** Muat data dari disk; jika korup, backup file rusak lalu buat data awal. */
  async load(): Promise<LoadResult> {
    await fs.mkdir(this.dir, { recursive: true })

    let rawText: string | null = null
    try {
      rawText = await fs.readFile(this.filePath, 'utf8')
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err
    }

    if (rawText === null) {
      // Coba pulihkan dari sisa file .tmp (mis. listrik mati saat menulis).
      const fromTmp = await this.tryReadTmp()
      if (fromTmp) {
        this.data = fromTmp
        await this.write(this.data)
        return { data: this.data, recovered: false }
      }
      this.data = createDefaultWorkspace()
      await this.write(this.data)
      return { data: this.data, recovered: false }
    }

    try {
      const parsed = parseWorkspace(JSON.parse(rawText))
      this.data = parsed
      return { data: this.data, recovered: false }
    } catch {
      const backup = path.join(this.dir, `workspace-data.corrupt.${this.now()}.json`)
      await fs.copyFile(this.filePath, backup).catch(() => undefined)
      this.data = createDefaultWorkspace()
      await this.write(this.data)
      return { data: this.data, recovered: true, corruptBackupPath: backup }
    }
  }

  private async tryReadTmp(): Promise<WorkspaceData | null> {
    try {
      const text = await fs.readFile(this.tmpPath, 'utf8')
      const parsed = parseWorkspace(JSON.parse(text))
      return parsed
    } catch {
      return null
    }
  }

  /** Salinan data saat ini (dibaca sinkron agar handler IPC sederhana). */
  getData(): WorkspaceData {
    return this.data
  }

  /** Ganti data di memori lalu tulis atomik ke disk. */
  async setData(next: WorkspaceData): Promise<WorkspaceData> {
    const validated = workspaceSchema.parse(next)
    this.data = validated
    this.onChange?.(validated)
    await this.write(validated)
    return this.data
  }

  /** Mutasi data dengan fungsi, validasi, lalu tulis atomik. */
  async update(mutator: (draft: WorkspaceData) => void): Promise<WorkspaceData> {
    const draft = structuredClone(this.data)
    mutator(draft)
    return this.setData(draft)
  }

  /** Tulis atomik: tmp → fsync → rename. Serialisasi penulisan agar tidak balapan. */
  private write(data: WorkspaceData): Promise<void> {
    const json = JSON.stringify(data, null, 2)
    const run = async (): Promise<void> => {
      await fs.mkdir(this.dir, { recursive: true })
      const handle = await fs.open(this.tmpPath, 'w')
      try {
        await handle.writeFile(json, 'utf8')
        await handle.sync()
      } finally {
        await handle.close()
      }
      // Di Windows, rename bisa gagal sementara jika antivirus/indexer memegang file.
      let lastErr: unknown
      for (let attempt = 0; attempt < 5; attempt++) {
        try {
          await fs.rename(this.tmpPath, this.filePath)
          return
        } catch (err) {
          lastErr = err
          const code = (err as NodeJS.ErrnoException).code
          if (code !== 'EPERM' && code !== 'EBUSY' && code !== 'EACCES') break
          await new Promise((r) => setTimeout(r, 25 * (attempt + 1)))
        }
      }
      throw lastErr
    }
    this.writeChain = this.writeChain.then(run, run)
    return this.writeChain
  }

  /** Pastikan semua penulisan selesai (dipanggil saat app quit). */
  async flush(): Promise<void> {
    await this.writeChain.catch(() => undefined)
  }
}
