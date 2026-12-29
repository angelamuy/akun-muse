import type { MediaItem, ProfileRecord, ProfileRuntimeStatus, RuntimeMap, WorkflowProject } from './types'

export interface QuickPromptExample {
  id: string
  label: string
  title: string
  prompt: string
}

export const QUICK_PROMPT_EXAMPLES: ReadonlyArray<QuickPromptExample> = [
  {
    id: 'product-ad',
    label: 'Iklan Produk',
    title: 'Iklan Produk Ringkas',
    prompt:
      'Buat video iklan produk sinematik berdurasi 15 detik, rasio 16:9.\n' +
      '0–4d (Pembuka): Close-up produk utama di atas meja batu gelap dengan cahaya samping hangat dan embun lembut.\n' +
      '4–11d (Inti): Kamera dolly-in perlahan mengitari produk, menyorot detail tekstur dan pantulan cahaya bersih.\n' +
      '11–15d (Penutup): Shot hero rapi dengan ruang kosong untuk logo, musik ambient elegan dan suara foley halus.'
  },
  {
    id: 'short-story',
    label: 'Cerita Pendek',
    title: 'Cerita Pendek Sinematik',
    prompt:
      'Buat video cerita pendek berdurasi 20 detik, rasio 16:9, suasana hangat sore hari.\n' +
      '0–6d (Pembuka): Karakter utama berjalan di jalanan kota dengan cahaya matahari sore dan efek bokeh lembut.\n' +
      '6–14d (Inti): Karakter berhenti, menoleh ke arah kamera sambil tersenyum tenang, kamera mengikuti dari samping.\n' +
      '14–20d (Penutup): Kamera menjauh perlahan memperlihatkan langit senja, transisi halus ke fade out.'
  },
  {
    id: 'reels-vertical',
    label: 'Reels 9:16',
    title: 'Video Reels 9:16',
    prompt:
      'Buat video vertikal Reels 9:16 berdurasi 12 detik yang dinamis dan modern.\n' +
      '0–3d (Hook): Gerakan whip-pan cepat membuka subjek utama di tengah frame dengan pencahayaan kontras bersih.\n' +
      '3–9d (Highlight): 2 potongan cepat menampilkan detail penting subjek dengan gerak halus dan konsisten.\n' +
      '9–12d (Penutup): Pose akhir stabil di tengah layar dengan suasana energetik dan audio ritmis ringan.'
  }
]

export interface PackagedAssetEntry {
  mediaId: string
  tag: string
  originalName: string
  zipFileName: string
  zipRelPath: string
  note: string
  mediaKind: MediaItem['mediaKind']
}

export interface ProductionKitManifest {
  slug: string
  kitFolderName: string
  zipFileName: string
  assets: PackagedAssetEntry[]
  masterBriefMd: string
  manifestJson: string
  defaultHandoffPrompt: string
}

export function slugifyProjectTitle(title: string): string {
  const s = title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
  return s || 'paket-muse'
}

function sanitizeZipSegment(name: string): string {
  const extMatch = name.match(/(\.[A-Za-z0-9]{1,8})$/)
  const ext = extMatch ? extMatch[1].toLowerCase() : ''
  const stem = (ext ? name.slice(0, -ext.length) : name)
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32)
  return `${stem || 'file'}${ext}`
}

/**
 * Menyusun isi Paket `.ZIP` ringkas untuk Akun Muse v3.2:
 * - `00-INSTRUKSI-MUSE.md` (prompt utuh + tabel referensi + instruksi 0% → 100%)
 * - `01-MANIFEST.json` (metadata terstruktur untuk pembacaan otomatis)
 * - `assets/ref-XX-<cleanName>` (seluruh bahan referensi multimodal)
 */
export function buildProductionKitManifest(
  project: WorkflowProject,
  mediaList: ReadonlyArray<MediaItem>
): ProductionKitManifest {
  const slug = slugifyProjectTitle(project.title)
  const kitFolderName = `${slug}-kit`
  const zipFileName = `${slug}-muse-kit.zip`

  const mediaById = new Map(mediaList.map((m) => [m.id, m]))
  const assets: PackagedAssetEntry[] = []

  project.references.forEach((ref, i) => {
    const m = mediaById.get(ref.mediaId)
    if (!m) return
    const idx = String(i + 1).padStart(2, '0')
    const cleanName = sanitizeZipSegment(m.originalName)
    const zipFile = `ref-${idx}-${cleanName}`
    assets.push({
      mediaId: m.id,
      tag: `@Bahan${idx}`,
      originalName: m.originalName,
      zipFileName: zipFile,
      zipRelPath: `assets/${zipFile}`,
      note: ref.note.trim(),
      mediaKind: m.mediaKind
    })
  })

  const promptBody = project.promptText.trim() || '(Belum ada prompt teks — mohon ikuti bahan referensi.)'

  const mdLines: string[] = [
    `# ${project.title}`,
    '',
    '> Kerjakan seluruh video dari awal (0%) hingga akhir (100%) sesuai prompt dan seluruh file referensi di dalam folder `assets/`.',
    '',
    '## 1. Prompt Alur Video Lengkap',
    '',
    promptBody,
    '',
    '## 2. Daftar Bahan Referensi (`assets/`)',
    ''
  ]

  if (assets.length === 0) {
    mdLines.push('_Tidak ada bahan referensi terlampir (murni prompt teks)._')
  } else {
    mdLines.push('| Tag | File | Jenis | Catatan |')
    mdLines.push('| --- | --- | --- | --- |')
    for (const a of assets) {
      mdLines.push(`| ${a.tag} | \`${a.zipRelPath}\` | ${a.mediaKind} | ${a.note || '-'} |`)
    }
  }

  mdLines.push(
    '',
    '## 3. Instruksi Eksekusi',
    '1. Jaga konsistensi visual subjek, produk, warna, dan gaya dari awal (0%) hingga akhir (100%).',
    '2. Manfaatkan seluruh file referensi di folder `assets/` sesuai urutan dan catatan di atas.',
    '3. Hasilkan video utuh sesuai arahan prompt hingga selesai.'
  )

  const masterBriefMd = mdLines.join('\n')

  const manifestJson = JSON.stringify(
    {
      schema: 'akun-muse-kit/v2',
      title: project.title,
      promptText: project.promptText,
      assets: assets.map((a) => ({
        tag: a.tag,
        file: a.zipRelPath,
        originalName: a.originalName,
        mediaKind: a.mediaKind,
        note: a.note
      }))
    },
    null,
    2
  )

  const refSummary =
    assets.length > 0
      ? ` dan ${assets.length} file referensi di folder "assets/" (${assets.map((a) => a.tag).join(', ')})`
      : ''

  const defaultHandoffPrompt = [
    `Saya mengunggah paket "${zipFileName}".`,
    `Mohon baca file "00-INSTRUKSI-MUSE.md"${refSummary}, lalu kerjakan video "${project.title}" secara lengkap dari awal (0%) hingga akhir (100%) sesuai instruksi berikut:`,
    promptBody
  ].join('\n\n')

  return {
    slug,
    kitFolderName,
    zipFileName,
    assets,
    masterBriefMd,
    manifestJson,
    defaultHandoffPrompt
  }
}

export type AccountAvailabilityState = 'ready' | 'rendering' | 'cooldown' | 'login_required'

export interface AccountAvailability {
  state: AccountAvailabilityState
  cooldownRemainingMs: number
  isLive: boolean
}

export function computeAccountAvailability(
  profile: ProfileRecord,
  runtime: ProfileRuntimeStatus | undefined,
  nowUtc = Date.now()
): AccountAvailability {
  const isLive = Boolean(runtime && runtime.pageState !== 'sleeping')
  if (profile.authState === 'login_required') {
    return { state: 'login_required', cooldownRemainingMs: 0, isLive }
  }
  if (profile.cooldownUntilUtc !== null && profile.cooldownUntilUtc > nowUtc) {
    return { state: 'cooldown', cooldownRemainingMs: profile.cooldownUntilUtc - nowUtc, isLive }
  }
  if (runtime?.isRendering) {
    return { state: 'rendering', cooldownRemainingMs: 0, isLive }
  }
  return { state: 'ready', cooldownRemainingMs: 0, isLive }
}

export function pickBestAccountForProject(
  profiles: ReadonlyArray<ProfileRecord>,
  runtimeMap: RuntimeMap,
  preferredProfileId: string | null = null,
  nowUtc = Date.now()
): ProfileRecord | null {
  if (profiles.length === 0) return null

  const eligible = profiles
    .map((profile) => ({
      profile,
      avail: computeAccountAvailability(profile, runtimeMap[profile.id], nowUtc)
    }))
    .filter(({ avail }) => avail.state === 'ready' || avail.state === 'rendering')

  if (eligible.length === 0) return null

  const idleEligible = eligible.filter(({ avail }) => avail.state === 'ready')
  if (preferredProfileId) {
    const prefIdle = idleEligible.find(({ profile }) => profile.id === preferredProfileId)
    if (prefIdle) return prefIdle.profile
  }
  if (idleEligible.length > 0) {
    idleEligible.sort((a, b) => (a.profile.lastUsedAtUtc ?? 0) - (b.profile.lastUsedAtUtc ?? 0))
    return idleEligible[0].profile
  }
  if (preferredProfileId) {
    const prefAny = eligible.find(({ profile }) => profile.id === preferredProfileId)
    if (prefAny) return prefAny.profile
  }
  eligible.sort((a, b) => (a.profile.lastUsedAtUtc ?? 0) - (b.profile.lastUsedAtUtc ?? 0))
  return eligible[0].profile
}
