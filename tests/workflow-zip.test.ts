import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, test } from 'vitest'
import { MediaManager } from '../src/main/core/media-manager'
import { PackageBuilder } from '../src/main/core/package-builder'
import { createZipArchive, listZipEntries } from '../src/main/core/zip-builder'
import { AppDatabase } from '../src/main/db/database'
import { buildProductionKitManifest } from '../src/shared/workflow-compiler'

const tempDirs: string[] = []

function makeTemp(): string {
  const d = mkdtempSync(join(tmpdir(), 'akun-muse-zip-'))
  tempDirs.push(d)
  return d
}

afterEach(() => {
  for (const d of tempDirs.splice(0)) rmSync(d, { recursive: true, force: true })
})

describe('createZipArchive & listZipEntries (zero-dep PKZIP)', () => {
  test('mengompres teks dengan DEFLATE, menyimpan binary media dengan STORE, dan menjaga UTF-8 + CRC32', () => {
    const mdBytes = Buffer.from('# Brief Produksi Café — 0% sampai 100%\n'.repeat(10), 'utf8')
    const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4, 5])

    const zipBuf = createZipArchive([
      { name: '00-INSTRUKSI-MUSE.md', data: mdBytes, method: 'deflate' },
      { name: 'assets/produk-café.png', data: pngBytes, method: 'auto' }
    ])

    const parsed = listZipEntries(zipBuf)
    expect(parsed).toHaveLength(2)

    const mdEntry = parsed.find((e) => e.name === '00-INSTRUKSI-MUSE.md')!
    expect(mdEntry.method).toBe(8) // DEFLATE
    expect(mdEntry.compressedSize).toBeLessThan(mdEntry.uncompressedSize)
    expect(mdEntry.data.equals(mdBytes)).toBe(true)

    const imgEntry = parsed.find((e) => e.name === 'assets/produk-café.png')!
    expect(imgEntry.method).toBe(0) // STORE
    expect(imgEntry.data.equals(pngBytes)).toBe(true)
  })
})

describe('PackageBuilder v3.2 — prompt + referensi multimodal -> ZIP', () => {
  test('menghasilkan 00-INSTRUKSI-MUSE.md, 01-MANIFEST.json, assets/ref-01-*, dan ZIP valid', async () => {
    const dir = makeTemp()
    const db = new AppDatabase(join(dir, 'db.sqlite'))
    db.open()
    const media = new MediaManager(db, join(dir, 'media'))
    const builder = new PackageBuilder(db, media)

    const srcImg = join(dir, 'parfum.png')
    const fakePng = Buffer.from('FAKE_PNG_BINARY_CONTENT_12345')
    writeFileSync(srcImg, fakePng)
    const imp = await media.importFileAtomic(srcImg, { assetKind: 'reference' })
    expect(imp.ok).toBe(true)

    const proj = db.listWorkflowProjects()[0]
    db.updateWorkflowProject(proj.id, {
      title: 'Iklan Parfum Elegan',
      promptText: 'Buat iklan parfum 15 detik dari 0% sampai 100%.',
      references: [
        {
          mediaId: imp.item!.id,
          note: 'Botol kaca utama'
        }
      ]
    })

    const manifest = buildProductionKitManifest(db.getWorkflowProject(proj.id)!, media.listWithDiskStatus())
    expect(manifest.masterBriefMd).toContain('@Bahan01')
    expect(manifest.masterBriefMd).toContain('Botol kaca utama')
    expect(manifest.masterBriefMd).toContain('Buat iklan parfum 15 detik')
    expect(manifest.defaultHandoffPrompt).toContain(manifest.zipFileName)

    const built = await builder.buildForProject(proj.id)
    expect(built.ok).toBe(true)
    expect(built.pkg).toBeDefined()
    expect(existsSync(built.pkg!.folderPath)).toBe(true)
    expect(existsSync(built.pkg!.zipPath)).toBe(true)
    expect(built.pkg!.assetCount).toBe(1)

    const zipEntries = listZipEntries(readFileSync(built.pkg!.zipPath))
    const names = zipEntries.map((e) => e.name)
    expect(names).toContain('00-INSTRUKSI-MUSE.md')
    expect(names).toContain('01-MANIFEST.json')
    const assetEntry = zipEntries.find((e) => e.name.startsWith('assets/ref-01-'))!
    expect(assetEntry.data.equals(fakePng)).toBe(true)

    const updatedProj = db.getWorkflowProject(proj.id)!
    expect(updatedProj.lastPackageId).toBe(built.pkg!.id)
    expect(updatedProj.status).toBe('packaged')
    db.close()
  })

  test('menolak merakit ZIP jika prompt dan referensi sama-sama kosong', async () => {
    const dir = makeTemp()
    const db = new AppDatabase(join(dir, 'empty.sqlite'))
    db.open()
    const media = new MediaManager(db, join(dir, 'media'))
    const builder = new PackageBuilder(db, media)

    const proj = db.listWorkflowProjects()[0]
    const res = await builder.buildForProject(proj.id)
    expect(res.ok).toBe(false)
    db.close()
  })
})
