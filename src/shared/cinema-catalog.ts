import type { AspectRatio, ShotDuration } from './constants'

export type GenerationMode = 'text_to_video' | 'image_to_video' | 'reference_to_video' | 'extend_video'
export type MotionCategory = 'push_pull' | 'aerial_crane' | 'tracking_orbit' | 'handheld_specialty' | 'static_subtle'
export type MotionSpeed = 'subtle' | 'measured' | 'dynamic'
export type ShotSizeId = 'ecu' | 'cu' | 'medium' | 'medium_wide' | 'wide' | 'extreme_wide'
export type CameraAngleId = 'eye_level' | 'low_hero' | 'high_editorial' | 'overhead_90' | 'dutch_tilt' | 'over_shoulder' | 'fpv_pov'
export type CameraRigId =
  | 'arri_alexa35'
  | 'imax_70mm'
  | 'panavision_anamorphic'
  | 'kodak_35mm_500t'
  | 'indie_16mm'
  | 'phantom_highspeed'
export type LensFocalId = '14mm' | '24mm' | '35mm' | '50mm' | '85mm' | '135mm'
export type ApertureId = 'f/1.4' | 'f/2.8' | 'f/5.6' | 'f/11'
export type LightingPresetId =
  | 'golden_hour'
  | 'soft_commercial'
  | 'cyberpunk_neon'
  | 'chiaroscuro_noir'
  | 'overcast_diffused'
  | 'moonlit_rim'
  | 'warm_tungsten'
  | 'volumetric_godrays'
export type AtmosphereTagId =
  | 'volumetric_fog'
  | 'wet_reflections'
  | 'dust_motes'
  | 'gentle_wind'
  | 'warm_steam'
  | 'lens_halation'
export type AudioMode = 'synced_foley' | 'dialogue_scene' | 'cinematic_score' | 'muted'
export type ReferenceRole = 'character' | 'product' | 'first_frame' | 'style' | 'extend_clip'

export interface CameraMotionPreset {
  id: string
  label: string
  category: MotionCategory
  shortDesc: string
  directive: string
}

export const GENERATION_MODES: ReadonlyArray<{ id: GenerationMode; label: string; hint: string }> = [
  { id: 'text_to_video', label: 'Text-to-Video', hint: 'Murni dari teks' },
  { id: 'image_to_video', label: 'Image-to-Video', hint: 'Mulai dari frame pertama' },
  { id: 'reference_to_video', label: 'Reference (@Tag)', hint: 'Konsistensi karakter/produk' },
  { id: 'extend_video', label: 'Extend Clip', hint: 'Lanjutkan klip sebelumnya' }
]

export const MOTION_CATEGORIES: ReadonlyArray<{ id: 'all' | MotionCategory; label: string }> = [
  { id: 'all', label: 'Semua' },
  { id: 'push_pull', label: 'Push / Zoom' },
  { id: 'aerial_crane', label: 'Crane / Drone' },
  { id: 'tracking_orbit', label: 'Tracking / Orbit' },
  { id: 'handheld_specialty', label: 'Handheld / Unik' },
  { id: 'static_subtle', label: 'Statis / Halus' }
]

export const CAMERA_MOTIONS: ReadonlyArray<CameraMotionPreset> = [
  // Push / Pull (4)
  {
    id: 'slow_dolly_in',
    label: 'Slow Dolly In',
    category: 'push_pull',
    shortDesc: 'Maju perlahan menekan fokus emosi',
    directive: 'a controlled dolly-in push toward the subject on a straight track with natural parallax'
  },
  {
    id: 'dolly_out_reveal',
    label: 'Dolly Out Reveal',
    category: 'push_pull',
    shortDesc: 'Mundur membuka skala lingkungan',
    directive: 'a smooth dolly-out pull back that gradually reveals the expansive surrounding environment'
  },
  {
    id: 'crash_zoom',
    label: 'Crash Zoom',
    category: 'push_pull',
    shortDesc: 'Zoom cepat dramatis ke detail kunci',
    directive: 'an aggressive rapid crash zoom snapping tightly onto the focal subject with slight kinetic momentum'
  },
  {
    id: 'vertigo_dolly_zoom',
    label: 'Vertigo Dolly Zoom',
    category: 'push_pull',
    shortDesc: 'Efek ruang memampat/melebar dramatis',
    directive: 'a Hitchcock-style vertigo dolly zoom keeping subject scale steady while the background perspective warps'
  },
  // Aerial / Crane (4)
  {
    id: 'crane_up_reveal',
    label: 'Crane Up Reveal',
    category: 'aerial_crane',
    shortDesc: 'Naik tinggi membuka lanskap',
    directive: 'a sweeping jib crane rise ascending smoothly above the foreground to reveal the full scene below'
  },
  {
    id: 'pedestal_down',
    label: 'Pedestal Down',
    category: 'aerial_crane',
    shortDesc: 'Turun vertikal sejajar subjek',
    directive: 'a steady vertical pedestal drop descending smoothly from elevated height down to subject eye-line'
  },
  {
    id: 'fpv_drone_sweep',
    label: 'FPV Drone Sweep',
    category: 'aerial_crane',
    shortDesc: 'Terbang rendah lincah melewati objek',
    directive: 'an agile low-altitude FPV drone sweep banking fluidly past foreground elements through open space'
  },
  {
    id: 'high_aerial_orbit',
    label: 'High Aerial Orbit',
    category: 'aerial_crane',
    shortDesc: 'Mengitari dari ketinggian sinematik',
    directive: 'a grand elevated aerial drone orbit slowly circling the entire location in a wide arc'
  },
  // Tracking / Orbit (4)
  {
    id: 'hero_orbit_360',
    label: '360° Hero Orbit',
    category: 'tracking_orbit',
    shortDesc: 'Melingkari subjek penuh dramatis',
    directive: 'a continuous 360-degree circular orbit tracking tightly around the centered hero subject'
  },
  {
    id: 'lateral_tracking',
    label: 'Lateral Tracking',
    category: 'tracking_orbit',
    shortDesc: 'Geser menyamping sejajar aksi',
    directive: 'a crisp lateral sideways tracking shot gliding parallel to the subject across strong foreground parallax'
  },
  {
    id: 'lead_backward_tracking',
    label: 'Lead Tracking',
    category: 'tracking_orbit',
    shortDesc: 'Mundur memimpin subjek berjalan',
    directive: 'a gimbal-stabilized backward lead tracking shot moving ahead of the subject as they advance'
  },
  {
    id: 'arc_around_subject',
    label: 'Arc Around',
    category: 'tracking_orbit',
    shortDesc: 'Busur 90° halus untuk produk/potret',
    directive: 'a silky 90-degree semicircular arc curving smoothly around the subject from side profile to front hero angle'
  },
  // Handheld / Specialty (4)
  {
    id: 'handheld_docu',
    label: 'Handheld Docu',
    category: 'handheld_specialty',
    shortDesc: 'Goyangan organik terasa nyata',
    directive: 'an organic breathing handheld documentary camera movement with subtle micro-jitters and immediacy'
  },
  {
    id: 'snorricam_mount',
    label: 'Snorricam',
    category: 'handheld_specialty',
    shortDesc: 'Kamera terkunci menghadap wajah subjek',
    directive: 'a chest-mounted Snorricam rig locking the subject sharp in the center while the background swings dynamically'
  },
  {
    id: 'steadicam_follow',
    label: 'Steadicam Follow',
    category: 'handheld_specialty',
    shortDesc: 'Mengikuti mulus di belakang/samping',
    directive: 'a fluid cinema Steadicam follow shot floating seamlessly behind and around the moving subject'
  },
  {
    id: 'whip_pan',
    label: 'Whip Pan',
    category: 'handheld_specialty',
    shortDesc: 'Sapuan cepat berenergi tinggi',
    directive: 'a snappy horizontal whip pan with natural directional motion blur landing firmly on the target frame'
  },
  // Static / Subtle (4)
  {
    id: 'locked_tripod',
    label: 'Locked Tripod',
    category: 'static_subtle',
    shortDesc: 'Terkunci mutlak tanpa gerak kamera',
    directive: 'a completely locked-off tripod frame with zero camera drift so all movement comes strictly from inside the frame'
  },
  {
    id: 'slow_pan',
    label: 'Slow Pan',
    category: 'static_subtle',
    shortDesc: 'Menyapu horizontal tenang & rapi',
    directive: 'a slow fluid-head horizontal pan sweeping calmly across the scene on a fixed tripod axis'
  },
  {
    id: 'subtle_tilt_up',
    label: 'Subtle Tilt Up',
    category: 'static_subtle',
    shortDesc: 'Mendongak pelan menampilkan ketinggian',
    directive: 'a gentle vertical tilt upward from ground detail to reveal the full silhouette and sky'
  },
  {
    id: 'rack_focus',
    label: 'Rack Focus',
    category: 'static_subtle',
    shortDesc: 'Pindah fokus tajam dari depan ke belakang',
    directive: 'a locked cinema frame executing a tactile rack focus pull from soft foreground element to crisp hero subject'
  }
]

export const MOTION_SPEEDS: ReadonlyArray<{ id: MotionSpeed; label: string; directive: string }> = [
  { id: 'subtle', label: 'Halus', directive: 'at a whisper-slow, meditative pace' },
  { id: 'measured', label: 'Sinematik', directive: 'at a deliberate, fluid cinema pace' },
  { id: 'dynamic', label: 'Cepat', directive: 'with brisk, kinetic high-energy velocity' }
]

export const SHOT_SIZES: ReadonlyArray<{ id: ShotSizeId; label: string; directive: string }> = [
  { id: 'ecu', label: 'Extreme Close-Up', directive: 'Extreme close-up macro framing' },
  { id: 'cu', label: 'Close-Up', directive: 'Tight close-up framing' },
  { id: 'medium', label: 'Medium Shot', directive: 'Classic medium framing' },
  { id: 'medium_wide', label: 'Medium Wide', directive: 'Medium-wide editorial framing' },
  { id: 'wide', label: 'Wide Shot', directive: 'Wide establishing framing' },
  { id: 'extreme_wide', label: 'Extreme Wide', directive: 'Vast extreme-wide epic framing' }
]

export const CAMERA_ANGLES: ReadonlyArray<{ id: CameraAngleId; label: string; directive: string }> = [
  { id: 'eye_level', label: 'Eye-Level', directive: 'at natural eye level' },
  { id: 'low_hero', label: 'Low Hero', directive: 'from a heroic low angle looking upward' },
  { id: 'high_editorial', label: 'High Angle', directive: 'from an elevated high angle looking down' },
  { id: 'overhead_90', label: 'Top-Down 90°', directive: 'from a strict 90-degree overhead bird-eye angle' },
  { id: 'dutch_tilt', label: 'Dutch Tilt', directive: 'with a subtle tense Dutch canted angle' },
  { id: 'over_shoulder', label: 'Over-Shoulder', directive: 'from an intimate over-the-shoulder perspective' },
  { id: 'fpv_pov', label: 'First-Person POV', directive: 'from an immersive first-person POV perspective' }
]

export const CAMERA_RIGS: ReadonlyArray<{ id: CameraRigId; label: string; badge: string; directive: string }> = [
  {
    id: 'arri_alexa35',
    label: 'ARRI Alexa 35',
    badge: 'Digital Cinema',
    directive: 'captured on ARRI Alexa 35 digital cinema camera with clean highlight roll-off and rich skin tones'
  },
  {
    id: 'imax_70mm',
    label: 'IMAX 70mm',
    badge: 'Grand Format',
    directive: 'shot on Grand Format 70mm film stock with monumental depth, fine grain, and expansive latitude'
  },
  {
    id: 'panavision_anamorphic',
    label: 'Panavision Anamorphic',
    badge: 'Widescreen Flare',
    directive: 'captured on vintage Panavision anamorphic glass with oval bokeh, gentle horizontal flares, and cinema texture'
  },
  {
    id: 'kodak_35mm_500t',
    label: 'Kodak 35mm 500T',
    badge: 'Analog Film',
    directive: 'filmed on Kodak Vision3 500T 35mm celluloid with authentic organic grain and deep shadow warmth'
  },
  {
    id: 'indie_16mm',
    label: 'Indie 16mm',
    badge: 'Raw Texture',
    directive: 'shot on grainy Super 16mm film stock with tactile raw halation and nostalgic indie character'
  },
  {
    id: 'phantom_highspeed',
    label: 'Phantom High-Speed',
    badge: 'Slow-Mo Crisp',
    directive: 'captured on Phantom Flex high-speed cinema camera with ultra-crisp micro-detail and velvety motion clarity'
  }
]

export const LENS_FOCALS: ReadonlyArray<{ id: LensFocalId; label: string; directive: string }> = [
  { id: '14mm', label: '14mm', directive: '14mm ultra-wide lens' },
  { id: '24mm', label: '24mm', directive: '24mm wide environmental lens' },
  { id: '35mm', label: '35mm', directive: '35mm classic narrative lens' },
  { id: '50mm', label: '50mm', directive: '50mm natural prime lens' },
  { id: '85mm', label: '85mm', directive: '85mm portrait telephoto prime' },
  { id: '135mm', label: '135mm', directive: '135mm compressed cinema telephoto' }
]

export const APERTURES: ReadonlyArray<{ id: ApertureId; label: string; directive: string }> = [
  { id: 'f/1.4', label: 'f/1.4', directive: 'f/1.4 razor-shallow depth of field with creamy bokeh' },
  { id: 'f/2.8', label: 'f/2.8', directive: 'f/2.8 balanced cinematic bokeh' },
  { id: 'f/5.6', label: 'f/5.6', directive: 'f/5.6 crisp layered focus' },
  { id: 'f/11', label: 'f/11', directive: 'f/11 deep front-to-back sharpness' }
]

export const LIGHTING_PRESETS: ReadonlyArray<{ id: LightingPresetId; label: string; swatch: string; directive: string }> = [
  {
    id: 'golden_hour',
    label: 'Golden Hour',
    swatch: 'linear-gradient(135deg,#f59e0b,#ea580c)',
    directive: 'low warm golden-hour sunlight casting long amber rim light and soft backlit haze'
  },
  {
    id: 'soft_commercial',
    label: 'Studio Commercial',
    swatch: 'linear-gradient(135deg,#e2e8f0,#94a3b8)',
    directive: 'clean diffused commercial studio softbox lighting with crisp specular reflections'
  },
  {
    id: 'cyberpunk_neon',
    label: 'Neon Night',
    swatch: 'linear-gradient(135deg,#06b6d4,#a855f7)',
    directive: 'drenched in contrasting cyan and magenta neon practical lights cutting through deep night shadows'
  },
  {
    id: 'chiaroscuro_noir',
    label: 'Chiaroscuro Noir',
    swatch: 'linear-gradient(135deg,#18181b,#52525b)',
    directive: 'high-contrast chiaroscuro noir key light carving dramatic shadows across the scene'
  },
  {
    id: 'overcast_diffused',
    label: 'Overcast Soft',
    swatch: 'linear-gradient(135deg,#cbd5e1,#64748b)',
    directive: 'natural overcast diffused daylight producing gentle shadow transitions and true-to-life color'
  },
  {
    id: 'moonlit_rim',
    label: 'Moonlit Blue',
    swatch: 'linear-gradient(135deg,#1e3a8a,#38bdf8)',
    directive: 'cool silver-blue moonlight sculpting crisp edge rims against velvet midnight darkness'
  },
  {
    id: 'warm_tungsten',
    label: 'Warm Tungsten',
    swatch: 'linear-gradient(135deg,#b45309,#fef08a)',
    directive: 'intimate practical warm tungsten interior glow with cozy golden pools of light'
  },
  {
    id: 'volumetric_godrays',
    label: 'God Rays',
    swatch: 'linear-gradient(135deg,#fcd34d,#6366f1)',
    directive: 'dramatic volumetric sunbeams piercing diagonally through atmospheric air'
  }
]

export const ATMOSPHERE_TAGS: ReadonlyArray<{ id: AtmosphereTagId; label: string; directive: string }> = [
  { id: 'volumetric_fog', label: 'Kabut Tipis', directive: 'subtle drifting volumetric mist' },
  { id: 'wet_reflections', label: 'Pantulan Basah', directive: 'rain-slick reflective surfaces' },
  { id: 'dust_motes', label: 'Partikel Debu', directive: 'floating backlit dust motes' },
  { id: 'gentle_wind', label: 'Angin Lembut', directive: 'gentle natural breeze rippling fabrics and foliage' },
  { id: 'warm_steam', label: 'Uap Hangat', directive: 'curling delicate wisps of warm steam' },
  { id: 'lens_halation', label: 'Halation Film', directive: 'soft warm analog halation glowing around highlights' }
]

export const AUDIO_MODES: ReadonlyArray<{ id: AudioMode; label: string }> = [
  { id: 'synced_foley', label: 'Foley & Ambience' },
  { id: 'dialogue_scene', label: 'Dialog + Foley' },
  { id: 'cinematic_score', label: 'Musik Sinematik' },
  { id: 'muted', label: 'Tanpa Audio (Mute)' }
]

export const REFERENCE_ROLES: ReadonlyArray<{ id: ReferenceRole; label: string; hint: string }> = [
  { id: 'character', label: 'Karakter', hint: 'Jaga wajah & pakaian' },
  { id: 'product', label: 'Produk', hint: 'Bentuk & label produk' },
  { id: 'first_frame', label: 'Frame Awal', hint: 'Mulai tepat dari gambar ini' },
  { id: 'style', label: 'Gaya Visual', hint: 'Palet warna & tekstur' },
  { id: 'extend_clip', label: 'Klip Lanjutan', hint: 'Sambung dari video ini' }
]

export interface ShotBeat {
  id: string
  startSec: number
  endSec: number
  text: string
}

export interface ShotReference {
  mediaId: string
  role: ReferenceRole
}

export interface ShotSpec {
  mode: GenerationMode
  aspectRatio: AspectRatio
  durationSec: ShotDuration
  subject: string
  action: string
  setting: string
  multiBeatEnabled: boolean
  beats: ShotBeat[]
  cameraMotionId: string
  motionSpeed: MotionSpeed
  shotSize: ShotSizeId
  cameraAngle: CameraAngleId
  cameraRig: CameraRigId
  lensFocal: LensFocalId
  aperture: ApertureId
  lighting: LightingPresetId
  atmosphere: AtmosphereTagId[]
  audioMode: AudioMode
  ambienceSfx: string
  dialogueLine: string
  musicMood: string
  references: ShotReference[]
  negativeNotes: string
}

export function createDefaultShotSpec(): ShotSpec {
  return {
    mode: 'text_to_video',
    aspectRatio: '16:9',
    durationSec: 10,
    subject: '',
    action: '',
    setting: '',
    multiBeatEnabled: false,
    beats: [],
    cameraMotionId: 'slow_dolly_in',
    motionSpeed: 'measured',
    shotSize: 'medium',
    cameraAngle: 'eye_level',
    cameraRig: 'arri_alexa35',
    lensFocal: '35mm',
    aperture: 'f/2.8',
    lighting: 'golden_hour',
    atmosphere: ['dust_motes'],
    audioMode: 'synced_foley',
    ambienceSfx: '',
    dialogueLine: '',
    musicMood: '',
    references: [],
    negativeNotes: ''
  }
}

export interface StarterTemplate {
  id: string
  title: string
  subtitle: string
  spec: ShotSpec
}

export const STARTER_TEMPLATES: ReadonlyArray<StarterTemplate> = [
  {
    id: 'product_macro',
    title: 'Iklan Produk Makro',
    subtitle: 'Phantom Slow-Mo · 16:9 · 8d',
    spec: {
      ...createDefaultShotSpec(),
      aspectRatio: '16:9',
      durationSec: 8,
      subject: 'Botol parfum kaca amber minimalis dengan tetesan embun halus di permukaan',
      action: 'Air kristal memercik pelan melewati belakang botol saat cahaya menyapu label emas',
      setting: 'Di atas lempeng batu travertine gelap dengan latar bokeh hangat',
      cameraMotionId: 'arc_around_subject',
      motionSpeed: 'subtle',
      shotSize: 'ecu',
      cameraAngle: 'low_hero',
      cameraRig: 'phantom_highspeed',
      lensFocal: '85mm',
      aperture: 'f/2.8',
      lighting: 'soft_commercial',
      atmosphere: ['warm_steam', 'lens_halation'],
      audioMode: 'synced_foley',
      ambienceSfx: 'Crisp delicate water droplet splashes and resonant glass shimmer'
    }
  },
  {
    id: 'scifi_anamorphic',
    title: 'Sci-Fi Anamorphic',
    subtitle: 'Panavision 21:9 · 15d',
    spec: {
      ...createDefaultShotSpec(),
      aspectRatio: '21:9',
      durationSec: 15,
      subject: 'Penjelajah ruang angkasa mengenakan jaket teknis putih matte dan helm kaca reflektif',
      action: 'Berjalan tenang mendekati tepi balkon kaca menghadap kota futuristik berhujan',
      setting: 'Skybridge kota neon bertingkat tinggi saat malam hari dengan lampu kendaraan melayang jauh',
      cameraMotionId: 'crane_up_reveal',
      motionSpeed: 'measured',
      shotSize: 'medium_wide',
      cameraAngle: 'low_hero',
      cameraRig: 'panavision_anamorphic',
      lensFocal: '35mm',
      aperture: 'f/1.4',
      lighting: 'cyberpunk_neon',
      atmosphere: ['wet_reflections', 'volumetric_fog', 'lens_halation'],
      audioMode: 'cinematic_score',
      ambienceSfx: 'Soft pattering rain on visor, distant low city hover hum',
      musicMood: 'Atmospheric synth swells with deep sub-bass pulse'
    }
  },
  {
    id: 'reels_fashion',
    title: 'Reels Fashion 9:16',
    subtitle: 'Steadicam · 9:16 · 10d',
    spec: {
      ...createDefaultShotSpec(),
      aspectRatio: '9:16',
      durationSec: 10,
      subject: 'Model muda mengenakan coat linen krem dan kacamata hitam klasik',
      action: 'Melangkah percaya diri melintasi zebra cross sambil menoleh lembut ke arah kamera',
      setting: 'Jalanan kota tua berarsitektur batu dengan cahaya sore hangat memantul di jendela kafe',
      cameraMotionId: 'lead_backward_tracking',
      motionSpeed: 'measured',
      shotSize: 'medium',
      cameraAngle: 'eye_level',
      cameraRig: 'kodak_35mm_500t',
      lensFocal: '50mm',
      aperture: 'f/1.4',
      lighting: 'golden_hour',
      atmosphere: ['gentle_wind', 'lens_halation'],
      audioMode: 'synced_foley',
      ambienceSfx: 'Soft heels clicking on cobblestone, breezy city afternoon murmur'
    }
  },
  {
    id: 'coffee_cinema',
    title: 'Kopi & Kuliner Sinematik',
    subtitle: 'Locked + Steam · 9:16 · 8d',
    spec: {
      ...createDefaultShotSpec(),
      aspectRatio: '9:16',
      durationSec: 8,
      subject: 'Cangkir keramik putih berisi espresso panas dengan krema cokelat keemasan',
      action: 'Susu dingin dituang perlahan membentuk pusaran satin keemasan di dalam cangkir',
      setting: 'Meja kayu walnut di sudut kedai kopi tenang dekat jendela besar',
      cameraMotionId: 'slow_dolly_in',
      motionSpeed: 'subtle',
      shotSize: 'cu',
      cameraAngle: 'high_editorial',
      cameraRig: 'arri_alexa35',
      lensFocal: '50mm',
      aperture: 'f/2.8',
      lighting: 'warm_tungsten',
      atmosphere: ['warm_steam', 'dust_motes'],
      audioMode: 'synced_foley',
      ambienceSfx: 'Warm velvety milk pouring, subtle cafe ceramic clink'
    }
  },
  {
    id: 'single_take_20s',
    title: 'Single-Take Cerita 20d',
    subtitle: 'Multi-Beat Timeline · 16:9 · 20d',
    spec: {
      ...createDefaultShotSpec(),
      aspectRatio: '16:9',
      durationSec: 20,
      subject: 'Pengrajin jam tua berkacamata tipis mengenakan apron kulit di bengkel kayu klasik',
      action: 'Merakit roda gigi mikro hingga jam berdetak hidup tepat di bawah sinar matahari sore',
      setting: 'Meja kerja penuh perkakas kuningan dengan jendela berdebu menghadap cahaya matahari',
      multiBeatEnabled: true,
      beats: [
        { id: 'b1', startSec: 0, endSec: 6, text: 'Wide reveal of the cluttered wooden watchmaker desk bathed in diagonal sunbeams.' },
        { id: 'b2', startSec: 6, endSec: 13, text: 'Hands steadily lower a gleaming brass gear into the intricate open timepiece with tweezers.' },
        { id: 'b3', startSec: 13, endSec: 20, text: 'The balance wheel springs to life as the watchmaker smiles subtly and exhales.' }
      ],
      cameraMotionId: 'slow_dolly_in',
      motionSpeed: 'subtle',
      shotSize: 'medium',
      cameraAngle: 'over_shoulder',
      cameraRig: 'imax_70mm',
      lensFocal: '35mm',
      aperture: 'f/2.8',
      lighting: 'volumetric_godrays',
      atmosphere: ['dust_motes', 'lens_halation'],
      audioMode: 'synced_foley',
      ambienceSfx: 'Delicate metallic tweezers click followed by crisp steady mechanical watch ticking'
    }
  }
]
