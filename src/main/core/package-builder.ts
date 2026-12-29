import { existsSync } from 'node:fs'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { buildProductionKitManifest } from '../../shared/workflow-compiler'
import type { ProductionPackage, WorkflowProject } from '../../shared/types'
import type { AppDatabase } from '../db/database'
import type { MediaManager } from './media-manager'
import { createZipArchive, type ZipInputEntry } from './zip-builder'

/**
 * Merakit seluruh alur produksi video (0% -> 100%) + referensi media
 * ke dalam satu folder terstruktur lalu mengompresnya menjadi file `.zip`
 * siap diunggah langsung ke akun `muse.ai`.
 */
export class PackageBuilder {
  private readonly db: AppDatabase
  private readonly media: MediaManager

  constructor(db: AppDatabase, media: MediaManager) {
    this.db = db
    this.media = media
  }

  getPackagesRoot(): string {
    return path.join(this.media.getMediaRoot(), 'packages')
  }

  async buildForProject(projectId: string): Promise<{ ok: boolean; pkg?: ProductionPackage; reason?: string }> {
    const project: WorkflowProject | null = this.db.getWorkflowProject(projectId)
    if (!project) return { ok: false, reason: 'Proyek alur produksi tidak ditemukan.' }
    if (project.scenes.length === 0) return { ok: false, reason: 'Tambahkan minimal 1 adegan sebelum merakit ZIP.' }

    const mediaList = this.media.listWithDiskStatus()
    const manifest = buildProductionKitManifest(project, mediaList)

    const packagesRoot = this.getPackagesRoot()
    await fs.mkdir(packagesRoot, { recursive: true })

    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
    const runDir = path.join(packagesRoot, `${manifest.slug}-${stamp}`)
    const kitDir = path.join(runDir, manifest.kitFolderName)
    const assetsDir = path.join(kitDir, 'assets')

    await fs.mkdir(assetsDir, { recursive: true })

    const briefBuf = Buffer.from(manifest.masterBriefMd, 'utf8')
    const jsonBuf = Buffer.from(manifest.storyboardJson, 'utf8')
    const promptsBuf = Buffer.from(manifest.perScenePromptsTxt, 'utf8')

    await fs.writeFile(path.join(kitDir, '00-INSTRUKSI-UTAMA-MUSE.md'), briefBuf)
    await fs.writeFile(path.join(kitDir, '01-STORYBOARD-TIMELINE.json'), jsonBuf)
    await fs.writeFile(path.join(kitDir, '02-PROMPT-PER-ADEGAN.txt'), promptsBuf)

    const zipEntries: ZipInputEntry[] = [
      { name: '00-INSTRUKSI-UTAMA-MUSE.md', data: briefBuf, method: 'deflate' },
      { name: '01-STORYBOARD-TIMELINE.json', data: jsonBuf, method: 'deflate' },
      { name: '02-PROMPT-PER-ADEGAN.txt', data: promptsBuf, method: 'deflate' }
    ]

    let copiedAssetCount = 0
    for (const asset of manifest.assets) {
      const m = mediaList.find((x) => x.id === asset.mediaId)
      if (!m) continue
      const srcFull = this.media.resolveFullPath(m.relativePath)
      if (!existsSync(srcFull)) continue
      const destFull = path.join(assetsDir, asset.zipFileName)
      const data = await fs.readFile(srcFull)
      await fs.writeFile(destFull, data)
      zipEntries.push({ name: asset.zipRelPath, data, method: 'auto' })
      copiedAssetCount++
    }

    const zipBuf = createZipArchive(zipEntries)
    const zipPath = path.join(runDir, manifest.zipFileName)
    const tmpZipPath = `${zipPath}.tmp`
    await fs.writeFile(tmpZipPath, zipBuf)
    await fs.rename(tmpZipPath, zipPath)

    const pkg = this.db.insertPackage({
      projectId: project.id,
      projectTitle: project.title,
      folderPath: kitDir,
      zipPath,
      zipName: manifest.zipFileName,
      zipSizeBytes: zipBuf.length,
      sceneCount: project.scenes.length,
      assetCount: copiedAssetCount,
      totalDurationSec: manifest.totalDurationSec
    })

    this.db.updateWorkflowProject(project.id, {
      lastPackageId: pkg.id,
      status: project.status === 'done' ? 'done' : 'packaged'
    })

    return { ok: true, pkg: { ...pkg, existsOnDisk: true } }
  }

  async deletePackage(packageId: string): Promise<boolean> {
    const rec = this.db.deletePackageRecord(packageId)
    if (!rec) return false
    const runDir = path.dirname(rec.zipPath)
    if (existsSync(runDir)) {
      await fs.rm(runDir, { recursive: true, force: true }).catch(() => undefined)
    }
    return true
  }
}
