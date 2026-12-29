import {
  APERTURES,
  ATMOSPHERE_TAGS,
  CAMERA_ANGLES,
  CAMERA_MOTIONS,
  CAMERA_RIGS,
  LENS_FOCALS,
  LIGHTING_PRESETS,
  MOTION_SPEEDS,
  REFERENCE_ROLES,
  SHOT_SIZES,
  type ReferenceRole,
  type ShotSpec
} from './cinema-catalog'
import type { ProfileRecord, ProfileRuntimeStatus, ResolvedRefInput, RuntimeMap } from './types'

export interface CompiledRefBinding {
  tag: string
  mediaId: string
  fileName: string
  role: ReferenceRole
  roleLabel: string
  kind: 'image' | 'video' | 'audio'
}

export interface CompiledPromptResult {
  prompt: string
  refBindings: CompiledRefBinding[]
  checklist: string[]
}

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.round(sec))
  const m = Math.floor(s / 60)
  const r = s % 60
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`
}

function findById<T extends { id: string }>(list: ReadonlyArray<T>, id: string): T | undefined {
  return list.find((item) => item.id === id)
}

/**
 * Kompilator deterministik Cinema Studio → Muse Video 2 (720p 24fps, 5–30 detik, audio native).
 * Memisahkan secara tegas:
 * 1. Referensi multimodal (@Image1, @Video1, @Audio1)
 * 2. Subjek & Aksi / Multi-Beat Timeline
 * 3. Mekanika Kamera & Optik (Higgsfield-style locked parameters)
 * 4. Pencahayaan & Atmosfer
 * 5. Audio Native & Spesifikasi Format
 */
export function compileMusePrompt(
  spec: ShotSpec,
  resolvedRefs: ReadonlyArray<ResolvedRefInput> = []
): CompiledPromptResult {
  const refBindings: CompiledRefBinding[] = []
  let imgIdx = 0
  let vidIdx = 0
  let audIdx = 0

  for (const ref of resolvedRefs) {
    let tag: string
    if (ref.kind === 'video') {
      vidIdx++
      tag = `@Video${vidIdx}`
    } else if (ref.kind === 'audio') {
      audIdx++
      tag = `@Audio${audIdx}`
    } else {
      imgIdx++
      tag = `@Image${imgIdx}`
    }
    const roleMeta = findById(REFERENCE_ROLES, ref.role)
    refBindings.push({
      tag,
      mediaId: ref.mediaId,
      fileName: ref.fileName,
      role: ref.role,
      roleLabel: roleMeta?.label ?? ref.role,
      kind: ref.kind
    })
  }

  const lines: string[] = []

  // Mode header & multimodal bindings
  if (refBindings.length > 0) {
    const bindingClauses = refBindings.map((b) => {
      if (b.role === 'first_frame') return `Use ${b.tag} as the exact opening first frame`
      if (b.role === 'extend_clip') return `Seamlessly extend and continue from the final frame of ${b.tag}`
      if (b.role === 'character') return `Keep the exact character identity, face, and outfit from ${b.tag}`
      if (b.role === 'product') return `Preserve exact product shape, color, and label details from ${b.tag}`
      return `Match the color palette, visual tone, and lighting texture of ${b.tag}`
    })
    lines.push(`[REFERENCES] ${bindingClauses.join('. ')}.`)
  } else if (spec.mode === 'extend_video') {
    lines.push('[MODE] Continue seamlessly from the previous video sequence preserving subject, lighting, and momentum.')
  }

  // Subject & physical action separated cleanly from camera mechanics
  const subject = spec.subject.trim()
  const action = spec.action.trim()
  const setting = spec.setting.trim()

  const sceneParts: string[] = []
  if (subject) sceneParts.push(`Subject: ${subject}.`)
  if (action) sceneParts.push(`Action: ${action}.`)
  if (setting) sceneParts.push(`Setting: ${setting}.`)
  if (sceneParts.length > 0) {
    lines.push(`[SCENE] ${sceneParts.join(' ')}`)
  }

  // Optional single-take multi-beat choreography (ideal for 10–30s Muse Video 2 clips)
  const validBeats = spec.multiBeatEnabled ? spec.beats.filter((b) => b.text.trim().length > 0) : []
  if (validBeats.length > 0) {
    const beatLines = validBeats.map((b) => `[${fmtTime(b.startSec)}–${fmtTime(b.endSec)}] ${b.text.trim()}`)
    lines.push(`[TIMELINE]\n${beatLines.join('\n')}`)
  }

  // Camera mechanics & virtual cinema rig (locked physical directives)
  const motion = findById(CAMERA_MOTIONS, spec.cameraMotionId) ?? CAMERA_MOTIONS[0]
  const speed = findById(MOTION_SPEEDS, spec.motionSpeed) ?? MOTION_SPEEDS[1]
  const size = findById(SHOT_SIZES, spec.shotSize) ?? SHOT_SIZES[2]
  const angle = findById(CAMERA_ANGLES, spec.cameraAngle) ?? CAMERA_ANGLES[0]
  const rig = findById(CAMERA_RIGS, spec.cameraRig) ?? CAMERA_RIGS[0]
  const lens = findById(LENS_FOCALS, spec.lensFocal) ?? LENS_FOCALS[2]
  const aperture = findById(APERTURES, spec.aperture) ?? APERTURES[1]

  lines.push(
    `[CAMERA] ${size.directive} ${angle.directive}, executing ${motion.directive} ${speed.directive}. Camera motion stays independent from subject motion. ${rig.directive}, ${lens.directive} at ${aperture.directive}.`
  )

  // Lighting & physical atmosphere
  const lighting = findById(LIGHTING_PRESETS, spec.lighting) ?? LIGHTING_PRESETS[0]
  const atmoDirectives = spec.atmosphere
    .map((id) => findById(ATMOSPHERE_TAGS, id)?.directive)
    .filter((d): d is string => Boolean(d))
  const atmoClause = atmoDirectives.length > 0 ? ` Atmosphere: ${atmoDirectives.join(', ')}.` : ''
  lines.push(`[LIGHTING] ${lighting.directive}.${atmoClause}`)

  // Native audio directive
  if (spec.audioMode === 'muted') {
    lines.push('[AUDIO] Muted, silent video with no background music or dialogue.')
  } else if (spec.audioMode === 'dialogue_scene') {
    const parts = ['Synchronized natural dialogue and room ambience.']
    if (spec.dialogueLine.trim()) parts.push(`Spoken line: "${spec.dialogueLine.trim()}".`)
    if (spec.ambienceSfx.trim()) parts.push(`Foley/SFX: ${spec.ambienceSfx.trim()}.`)
    lines.push(`[AUDIO] ${parts.join(' ')}`)
  } else if (spec.audioMode === 'cinematic_score') {
    const parts = ['Rich synchronized cinematic score.']
    if (spec.musicMood.trim()) parts.push(`Music mood: ${spec.musicMood.trim()}.`)
    if (spec.ambienceSfx.trim()) parts.push(`Layered SFX: ${spec.ambienceSfx.trim()}.`)
    lines.push(`[AUDIO] ${parts.join(' ')}`)
  } else {
    const sfx = spec.ambienceSfx.trim() || 'Natural synchronized environmental ambience and subtle physical foley'
    lines.push(`[AUDIO] ${sfx}.`)
  }

  // Output specs & negative constraints
  const neg = spec.negativeNotes.trim()
  const formatLine = `[FORMAT] ${spec.durationSec}s continuous shot, ${spec.aspectRatio} aspect ratio, 24fps filmic motion cadence, natural physics, photorealistic detail.`
  lines.push(neg ? `${formatLine} Avoid: ${neg}.` : formatLine)

  const checklist: string[] = [
    `${spec.aspectRatio}`,
    `${spec.durationSec} detik`,
    motion.label,
    rig.label,
    spec.audioMode === 'muted' ? 'Tanpa Audio' : 'Audio Aktif'
  ]
  if (refBindings.length > 0) {
    checklist.push(`${refBindings.length} Ref (${refBindings.map((b) => b.tag).join(', ')})`)
  }

  return {
    prompt: lines.join('\n\n'),
    refBindings,
    checklist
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
    return {
      state: 'cooldown',
      cooldownRemainingMs: profile.cooldownUntilUtc - nowUtc,
      isLive
    }
  }
  if (runtime?.isRendering) {
    return { state: 'rendering', cooldownRemainingMs: 0, isLive }
  }
  return { state: 'ready', cooldownRemainingMs: 0, isLive }
}

/**
 * Memilih akun Muse terbaik secara cerdas untuk meluncurkan shot baru:
 * - Tidak memilih akun `login_required` atau yang masih dalam masa cooldown.
 * - Mengutamakan akun yang sedang TIDAK `isRendering` (menyebar beban alami).
 * - Mengutamakan `preferredProfileId` bila memenuhi syarat dan tidak sedang render.
 * - Jika sama-sama idle, pilih akun paling lama tidak dipakai (`lastUsedAtUtc` terkecil / null).
 */
export function pickBestAccountForShot(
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
