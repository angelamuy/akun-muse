import {
  APERTURES,
  ATMOSPHERE_TAGS,
  AUDIO_MODES,
  CAMERA_ANGLES,
  CAMERA_MOTIONS,
  CAMERA_RIGS,
  LENS_FOCALS,
  LIGHTING_PRESETS,
  MOTION_SPEEDS,
  REFERENCE_ROLES,
  SHOT_SIZES
} from './cinema-catalog'
import { SCENE_STAGES, SCENE_TRANSITIONS } from './workflow-templates'
import type { MediaItem, ProfileRecord, ProfileRuntimeStatus, RuntimeMap, WorkflowProject } from './types'

export interface PackagedAssetEntry {
  mediaId: string
  tag: string
  role: string
  roleLabel: string
  originalName: string
  /** Nama file bersih di dalam folder `assets/` */
  zipFileName: string
  zipRelPath: string
  note: string
  applyToAllScenes: boolean
  mediaKind: MediaItem['mediaKind']
}

export interface ProductionKitManifest {
  slug: string
  kitFolderName: string
  zipFileName: string
  totalDurationSec: number
  assets: PackagedAssetEntry[]
  masterBriefMd: string
  storyboardJson: string
  perScenePromptsTxt: string
  defaultHandoffPrompt: string
}

function findById<T extends { id: string }>(list: ReadonlyArray<T>, id: string): T | undefined {
  return list.find((x) => x.id === id)
}

export function slugifyProjectTitle(title: string): string {
  const s = title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
  return s || 'proyek-muse'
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

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.round(sec))
  const m = Math.floor(s / 60)
  const r = s % 60
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`
}

/**
 * Menyusun seluruh isi Paket Produksi `.ZIP` secara deterministik:
 * - `00-INSTRUKSI-UTAMA-MUSE.md` (brief lengkap 0% → 100%)
 * - `01-STORYBOARD-TIMELINE.json` (manifest terstruktur untuk mesin/AI)
 * - `02-PROMPT-PER-ADEGAN.txt` (prompt sinematik siap salin per adegan)
 * - `assets/ref-XX-<role>-<name>` (bahan referensi terpetakan ke tag `@AssetXX`)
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
    const roleMeta = findById(REFERENCE_ROLES, ref.role)
    const cleanName = sanitizeZipSegment(m.originalName)
    const zipFile = `ref-${idx}-${ref.role}-${cleanName}`
    assets.push({
      mediaId: m.id,
      tag: `@Asset${idx}`,
      role: ref.role,
      roleLabel: roleMeta?.label ?? ref.role,
      originalName: m.originalName,
      zipFileName: zipFile,
      zipRelPath: `assets/${zipFile}`,
      note: ref.note.trim(),
      applyToAllScenes: ref.applyToAllScenes,
      mediaKind: m.mediaKind
    })
  })

  const assetByMediaId = new Map(assets.map((a) => [a.mediaId, a]))

  const rig = findById(CAMERA_RIGS, project.visualStyle.cameraRig) ?? CAMERA_RIGS[0]
  const lens = findById(LENS_FOCALS, project.visualStyle.lensFocal) ?? LENS_FOCALS[2]
  const aperture = findById(APERTURES, project.visualStyle.aperture) ?? APERTURES[1]
  const lighting = findById(LIGHTING_PRESETS, project.visualStyle.lighting) ?? LIGHTING_PRESETS[0]
  const audioModeMeta = findById(AUDIO_MODES, project.audioMode) ?? AUDIO_MODES[0]
  const atmoNames = project.visualStyle.atmosphere
    .map((id) => findById(ATMOSPHERE_TAGS, id)?.directive)
    .filter((d): d is string => Boolean(d))

  let cursorSec = 0
  const timelineScenes = project.scenes.map((sc, idx) => {
    const startSec = cursorSec
    const endSec = cursorSec + sc.durationSec
    cursorSec = endSec
    const stageMeta = findById(SCENE_STAGES, sc.stage)
    const motion = findById(CAMERA_MOTIONS, sc.cameraMotionId) ?? CAMERA_MOTIONS[0]
    const speed = findById(MOTION_SPEEDS, sc.motionSpeed) ?? MOTION_SPEEDS[1]
    const size = findById(SHOT_SIZES, sc.shotSize) ?? SHOT_SIZES[2]
    const angle = findById(CAMERA_ANGLES, sc.cameraAngle) ?? CAMERA_ANGLES[0]
    const transition = findById(SCENE_TRANSITIONS, sc.transition) ?? SCENE_TRANSITIONS[0]

    const linkedAssets = assets.filter(
      (a) => a.applyToAllScenes || sc.referenceMediaIds.includes(a.mediaId)
    )
    const refDirectives = linkedAssets.map((a) => `${a.tag} (${a.zipRelPath}, ${a.roleLabel})`)

    const scenePromptLines = [
      `SCENE ${String(idx + 1).padStart(2, '0')} [${fmtTime(startSec)}-${fmtTime(endSec)}] — ${sc.title} (${stageMeta?.label ?? sc.stage})`,
      linkedAssets.length > 0 ? `References: ${refDirectives.join('; ')}.` : '',
      sc.subjectAction.trim() ? `Action: ${sc.subjectAction.trim()}.` : '',
      sc.setting.trim() ? `Setting: ${sc.setting.trim()}.` : '',
      `Camera: ${size.directive} ${angle.directive}, ${motion.directive} ${speed.directive}. Camera motion stays independent from subject motion. ${rig.directive}, ${lens.directive} at ${aperture.directive}.`,
      `Lighting: ${lighting.directive}.${atmoNames.length > 0 ? ` Atmosphere: ${atmoNames.join(', ')}.` : ''}`,
      project.audioMode === 'muted'
        ? 'Audio: Muted (no dialogue or music).'
        : `Audio (${audioModeMeta.label}): ${sc.audioDetail.trim() || 'Natural synchronized ambience and foley.'}`,
      `Transition to next: ${transition.directive}.`
    ].filter(Boolean)

    return {
      order: idx + 1,
      id: sc.id,
      stage: sc.stage,
      stageLabel: stageMeta?.label ?? sc.stage,
      title: sc.title,
      startSec,
      endSec,
      durationSec: sc.durationSec,
      timecode: `${fmtTime(startSec)} - ${fmtTime(endSec)}`,
      subjectAction: sc.subjectAction,
      setting: sc.setting,
      cameraMotion: motion.label,
      cameraMotionDirective: motion.directive,
      motionSpeed: speed.label,
      shotSize: size.label,
      cameraAngle: angle.label,
      transition: transition.label,
      audioDetail: sc.audioDetail,
      assets: linkedAssets.map((a) => ({ tag: a.tag, path: a.zipRelPath, role: a.role })),
      compiledPrompt: scenePromptLines.join('\n')
    }
  })

  const totalDurationSec = cursorSec

  // 00-INSTRUKSI-UTAMA-MUSE.md
  const mdLines: string[] = [
    `# PAKET PRODUKSI VIDEO — ${project.title}`,
    '',
    '> Kerjakan seluruh video ini dari **0% (Pembuka)** hingga **100% (Penutup)** sesuai urutan adegan, gaya visual, dan bahan referensi di folder `assets/`.',
    '',
    '## 1. Spesifikasi Utama',
    `- **Judul Proyek:** ${project.title}`,
    `- **Rasio Aspek:** ${project.aspectRatio}`,
    `- **Total Durasi:** ${totalDurationSec} detik (${timelineScenes.length} adegan)`,
    `- **Mode Audio:** ${audioModeMeta.label}`,
    `- **Ringkasan Alur:** ${project.storySummary.trim() || '-'}`,
    '',
    '## 2. Gaya Visual & Aturan Konsistensi Global',
    `- **Kamera / Film Stock:** ${rig.label} — ${rig.directive}`,
    `- **Lensa & Aperture:** ${lens.label} at ${aperture.label} (${aperture.directive})`,
    `- **Pencahayaan:** ${lighting.label} — ${lighting.directive}`,
    `- **Atmosfer:** ${atmoNames.length > 0 ? atmoNames.join(', ') : 'Alami sesuai lokasi'}`,
    `- **Aturan Konsistensi:** ${project.visualStyle.consistencyRules.trim() || '-'}`,
    `- **Hindari (Negative):** ${project.visualStyle.negativeRules.trim() || '-'}`,
    '',
    '## 3. Daftar Bahan Referensi (`assets/`)',
    ''
  ]

  if (assets.length === 0) {
    mdLines.push('_Tidak ada file referensi terlampir (murni Text-to-Video)._')
  } else {
    mdLines.push('| Tag | File | Peran | Lingkup | Catatan |')
    mdLines.push('| --- | --- | --- | --- | --- |')
    for (const a of assets) {
      mdLines.push(
        `| ${a.tag} | \`${a.zipRelPath}\` | ${a.roleLabel} | ${a.applyToAllScenes ? 'Semua Adegan' : 'Adegan Tertentu'} | ${a.note || '-'} |`
      )
    }
  }

  mdLines.push('', '## 4. Alur Adegan Lengkap (0% → 100%)', '')
  for (const sc of timelineScenes) {
    mdLines.push(`### Adegan ${String(sc.order).padStart(2, '0')} · ${sc.title} (\`${sc.timecode}\`, ${sc.durationSec}d — ${sc.stageLabel})`)
    mdLines.push(`- **Subjek & Aksi:** ${sc.subjectAction.trim() || '-'}`)
    mdLines.push(`- **Latar / Lokasi:** ${sc.setting.trim() || '-'}`)
    mdLines.push(`- **Kamera:** ${sc.shotSize}, ${sc.cameraAngle}, **${sc.cameraMotion}** (${sc.motionSpeed})`)
    mdLines.push(`- **Audio:** ${project.audioMode === 'muted' ? 'Mute / tanpa audio' : sc.audioDetail.trim() || audioModeMeta.label}`)
    mdLines.push(`- **Transisi:** ${sc.transition}`)
    if (sc.assets.length > 0) {
      mdLines.push(`- **Referensi:** ${sc.assets.map((x) => `${x.tag} (\`${x.path}\`)`).join(', ')}`)
    }
    mdLines.push('')
  }

  mdLines.push(
    '## 5. Instruksi Eksekusi Akhir',
    '1. Gunakan seluruh aturan visual global agar warna, wajah karakter, dan produk konsisten di semua adegan.',
    '2. Kerjakan setiap adegan secara berurutan dari Adegan 01 sampai adegan terakhir sesuai durasi & transisi.',
    `3. Pastikan hasil akhir berasio **${project.aspectRatio}** dengan total durasi sekitar **${totalDurationSec} detik** (24fps).`,
    '4. Jika perlu dibagi menjadi beberapa klip render, gabungkan berurutan dengan transisi halus sehingga terasa satu video utuh.'
  )

  const masterBriefMd = mdLines.join('\n')

  // 01-STORYBOARD-TIMELINE.json
  const storyboardJson = JSON.stringify(
    {
      schema: 'akun-muse-production-kit/v1',
      title: project.title,
      storySummary: project.storySummary,
      aspectRatio: project.aspectRatio,
      audioMode: project.audioMode,
      totalDurationSec,
      visualStyle: {
        cameraRig: rig.label,
        lens: lens.label,
        aperture: aperture.label,
        lighting: lighting.label,
        atmosphere: atmoNames,
        consistencyRules: project.visualStyle.consistencyRules,
        negativeRules: project.visualStyle.negativeRules
      },
      assets: assets.map((a) => ({
        tag: a.tag,
        file: a.zipRelPath,
        role: a.role,
        roleLabel: a.roleLabel,
        applyToAllScenes: a.applyToAllScenes,
        note: a.note
      })),
      scenes: timelineScenes
    },
    null,
    2
  )

  // 02-PROMPT-PER-ADEGAN.txt
  const perScenePromptsTxt = timelineScenes
    .map((sc) => `${'='.repeat(64)}\n${sc.compiledPrompt}`)
    .join('\n\n')

  // Pesan singkat untuk ditempel bersama upload ZIP di muse.ai
  const defaultHandoffPrompt = [
    `Saya mengunggah paket produksi video lengkap: "${zipFileName}".`,
    `Mohon baca file utama "00-INSTRUKSI-UTAMA-MUSE.md" (serta "01-STORYBOARD-TIMELINE.json" dan "02-PROMPT-PER-ADEGAN.txt") dan gunakan seluruh file referensi di dalam folder "assets/".`,
    `Kerjakan alur video "${project.title}" secara lengkap dari awal (0%) hingga akhir (100%): ${timelineScenes.length} adegan, rasio ${project.aspectRatio}, total ${totalDurationSec} detik, konsisten dengan gaya kamera ${rig.label} (${lens.label} ${aperture.label}) dan pencahayaan ${lighting.label}.`
  ].join('\n\n')

  // Pastikan reference yang hilang tidak menyebabkan crash
  void assetByMediaId

  return {
    slug,
    kitFolderName,
    zipFileName,
    totalDurationSec,
    assets,
    masterBriefMd,
    storyboardJson,
    perScenePromptsTxt,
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
