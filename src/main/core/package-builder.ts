import { existsSync } from 'node:fs'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { buildProductionKitManifest } from '../../shared/workflow-compiler'
import type { ProductionPackage, WorkflowProject } from '../../shared/types'
import type { AppDatabase } from '../db/database'
import type { MediaManager } from './media-manager'
import { createZipArchive, type ZipInputEntry } from './zip-builder'

/**
 * Merakit prompt teks utuh + seluruh bahan referensi multimodal ke dalam folder rapi,
 * lalu mengompresnya menjadi file `.zip` siap di-drag & drop atau disuntikkan ke `muse.ai`.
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
    if (!project) return { ok: false, reason: 'Proyek tidak ditemukan.' }
    if (!project.promptText.trim() && project.references.length === 0) {
      return { ok: false, reason: 'Isi prompt teks atau tambahkan minimal 1 bahan referensi terlebih dahulu.' }
    }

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
    const jsonBuf = Buffer.from(manifest.manifestJson, 'utf8')

    await fs.writeFile(path.join(kitDir, '00-INSTRUKSI-MUSE.md'), briefBuf)
    await fs.writeFile(path.join(kitDir, '01-MANIFEST.json'), jsonBuf)

    const zipEntries: ZipInputEntry[] = [
      { name: '00-INSTRUKSI-MUSE.md', data: briefBuf, method: 'deflate' },
      { name: '01-MANIFEST.json', data: jsonBuf, method: 'deflate' }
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
      sceneCount: 1,
      assetCount: copiedAssetCount,
      totalDurationSec: 0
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
