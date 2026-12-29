import type { AspectRatio, ShotDuration } from './constants'
import type {
  AudioMode,
  CameraAngleId,
  CameraMotionPreset,
  MotionSpeed,
  ShotSizeId
} from './cinema-catalog'
import type { SceneStage, SceneTransition, VisualStyleSpec, WorkflowScene } from './types'

export const SCENE_STAGES: ReadonlyArray<{ id: SceneStage; label: string; color: string; bg: string }> = [
  { id: 'opening', label: 'Pembuka (0%)', color: 'var(--accent)', bg: 'var(--accent-soft)' },
  { id: 'buildup', label: 'Pengembangan', color: 'var(--amber)', bg: 'var(--amber-soft)' },
  { id: 'climax', label: 'Klimaks', color: 'var(--danger)', bg: 'var(--danger-soft)' },
  { id: 'closing', label: 'Penutup (100%)', color: 'var(--online)', bg: 'var(--online-soft)' }
]

export const SCENE_TRANSITIONS: ReadonlyArray<{ id: SceneTransition; label: string; directive: string }> = [
  { id: 'clean_cut', label: 'Clean Cut', directive: 'Clean hard cut straight into the next scene' },
  { id: 'match_cut', label: 'Match Cut', directive: 'Seamless graphic/motion match cut into the next scene' },
  { id: 'single_take', label: 'Single-Take', directive: 'Continuous unbroken single-take camera continuation' },
  { id: 'whip_pan', label: 'Whip Pan', directive: 'High-energy directional whip-pan transition' },
  { id: 'dissolve', label: 'Dissolve', directive: 'Smooth cross-dissolve bridge' },
  { id: 'fade_black', label: 'Fade to Black', directive: 'Slow cinematic fade to black at scene end' }
]

export function createDefaultVisualStyle(): VisualStyleSpec {
  return {
    cameraRig: 'arri_alexa35',
    lensFocal: '35mm',
    aperture: 'f/2.8',
    lighting: 'golden_hour',
    atmosphere: ['dust_motes'],
    consistencyRules: 'Jaga konsistensi wajah, pakaian, bentuk produk, dan palet warna di seluruh adegan.',
    negativeRules: 'watermark, teks acak, perubahan wajah, gerakan patah-patah'
  }
}

export function createBlankScene(index: number, stage: SceneStage = 'buildup', durationSec: ShotDuration = 8): WorkflowScene {
  const titles: Record<SceneStage, string> = {
    opening: 'Pembuka Visual',
    buildup: `Adegan ${String(index + 1).padStart(2, '0')}`,
    climax: 'Momen Klimaks',
    closing: 'Hero Penutup'
  }
  return {
    id: `sc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    stage,
    title: titles[stage],
    durationSec,
    subjectAction: '',
    setting: '',
    cameraMotionId: stage === 'opening' ? 'dolly_out_reveal' : stage === 'climax' ? 'arc_around_subject' : stage === 'closing' ? 'slow_dolly_in' : 'lateral_tracking',
    motionSpeed: stage === 'climax' ? 'dynamic' : 'measured',
    shotSize: stage === 'opening' ? 'wide' : stage === 'climax' ? 'cu' : 'medium',
    cameraAngle: stage === 'closing' ? 'low_hero' : 'eye_level',
    transition: stage === 'closing' ? 'fade_black' : 'clean_cut',
    audioDetail: '',
    referenceMediaIds: []
  }
}

export interface WorkflowTemplate {
  id: string
  title: string
  badge: string
  subtitle: string
  aspectRatio: AspectRatio
  audioMode: AudioMode
  storySummary: string
  visualStyle: VisualStyleSpec
  scenes: Array<Omit<WorkflowScene, 'id'>>
}

export type SceneMotionPick = CameraMotionPreset['id']

export const WORKFLOW_TEMPLATES: ReadonlyArray<WorkflowTemplate> = [
  {
    id: 'commercial_arc',
    title: 'Iklan Produk Komersial',
    badge: '4 Adegan · 30d',
    subtitle: 'Hook → Demo Makro → Aksi → Hero Penutup',
    aspectRatio: '16:9',
    audioMode: 'synced_foley',
    storySummary:
      'Iklan produk sinematik dari hook visual dramatis, close-up tekstur bahan, aksi pemakaian nyata, hingga shot hero penutup yang ikonik.',
    visualStyle: {
      cameraRig: 'phantom_highspeed',
      lensFocal: '85mm',
      aperture: 'f/2.8',
      lighting: 'soft_commercial',
      atmosphere: ['warm_steam', 'lens_halation'],
      consistencyRules: 'Pertahankan bentuk botol/produk, warna, dan tipografi label 100% identik di semua 4 adegan.',
      negativeRules: 'distorsi label, watermark, tangan aneh, flicker cahaya'
    },
    scenes: [
      {
        stage: 'opening',
        title: 'Visual Hook Produk',
        durationSec: 5,
        subjectAction: 'Produk muncul dramatis dari bayangan saat seberkas cahaya studio menyapu kontur permukaannya',
        setting: 'Studio gelap minimalis di atas lempeng batu travertine',
        cameraMotionId: 'slow_dolly_in',
        motionSpeed: 'measured',
        shotSize: 'medium',
        cameraAngle: 'low_hero',
        transition: 'match_cut',
        audioDetail: 'Subtle deep cinematic whoosh and soft glass shimmer',
        referenceMediaIds: []
      },
      {
        stage: 'buildup',
        title: 'Demo Makro & Tekstur',
        durationSec: 8,
        subjectAction: 'Tetesan embun kristal dan partikel cahaya mengalir halus melewati permukaan produk dalam slow-motion',
        setting: 'Latar bokeh hangat terfokus penuh pada detail material produk',
        cameraMotionId: 'arc_around_subject',
        motionSpeed: 'subtle',
        shotSize: 'ecu',
        cameraAngle: 'eye_level',
        transition: 'clean_cut',
        audioDetail: 'Crisp macro water droplet foley and airy tonal resonance',
        referenceMediaIds: []
      },
      {
        stage: 'climax',
        title: 'Aksi Pemakaian Nyata',
        durationSec: 10,
        subjectAction: 'Tangan mengambil produk dan menggunakannya dengan percaya diri dengan ekspresi puas',
        setting: 'Interior modern terang terkena cahaya pagi alami dari jendela besar',
        cameraMotionId: 'steadicam_follow',
        motionSpeed: 'measured',
        shotSize: 'medium_wide',
        cameraAngle: 'eye_level',
        transition: 'dissolve',
        audioDetail: 'Natural room ambience, crisp physical click/spray sound',
        referenceMediaIds: []
      },
      {
        stage: 'closing',
        title: 'Hero Frame Penutup',
        durationSec: 5,
        subjectAction: 'Produk berdiri gagah tepat di tengah frame dengan pencahayaan rim emas yang lembut dan stabil',
        setting: 'Latar studio bersih dengan ruang kosong nyaman untuk teks logo akhir',
        cameraMotionId: 'locked_tripod',
        motionSpeed: 'subtle',
        shotSize: 'cu',
        cameraAngle: 'low_hero',
        transition: 'fade_black',
        audioDetail: 'Clean resolving musical chime fading smoothly',
        referenceMediaIds: []
      }
    ]
  },
  {
    id: 'short_film_arc',
    title: 'Film Pendek Sinematik',
    badge: '4 Adegan · 45d',
    subtitle: 'Establish → Membangun → Klimaks → Resolusi',
    aspectRatio: '21:9',
    audioMode: 'cinematic_score',
    storySummary:
      'Alur film pendek anamorphic 4 babak dari pembukaan dunia yang luas, pergerakan karakter membangun ketegangan, klimaks emosional, hingga penutup tenang.',
    visualStyle: {
      cameraRig: 'panavision_anamorphic',
      lensFocal: '35mm',
      aperture: 'f/1.4',
      lighting: 'cyberpunk_neon',
      atmosphere: ['wet_reflections', 'volumetric_fog', 'lens_halation'],
      consistencyRules: 'Jaga konsistensi wajah tokoh utama, jaket, warna pencahayaan neon cyan-magenta, dan suasana kota hujan.',
      negativeRules: 'wajah berubah, gaya kartun, teks acak, gerakan kamera goyang berlebihan'
    },
    scenes: [
      {
        stage: 'opening',
        title: 'Establish Dunia',
        durationSec: 10,
        subjectAction: 'Kota futuristik berhujan hidup dengan lampu neon memantul di aspal basah dan kendaraan melayang di kejauhan',
        setting: 'Pemandangan skybridge tinggi dari atas saat malam berkabut',
        cameraMotionId: 'crane_up_reveal',
        motionSpeed: 'subtle',
        shotSize: 'extreme_wide',
        cameraAngle: 'high_editorial',
        transition: 'dissolve',
        audioDetail: 'Distant rainstorm, low city drone hum, slow atmospheric synth pad',
        referenceMediaIds: []
      },
      {
        stage: 'buildup',
        title: 'Langkah Karakter',
        durationSec: 10,
        subjectAction: 'Tokoh utama berjalan tenang menyusuri koridor basah sambil menoleh memeriksa sekeliling',
        setting: 'Gang kota berlampu neon biru dengan uap keluar dari ventilasi jalan',
        cameraMotionId: 'lead_backward_tracking',
        motionSpeed: 'measured',
        shotSize: 'medium',
        cameraAngle: 'eye_level',
        transition: 'clean_cut',
        audioDetail: 'Footsteps splashing lightly on puddles, rising tense pulse',
        referenceMediaIds: []
      },
      {
        stage: 'climax',
        title: 'Klimaks Penemuan',
        durationSec: 15,
        subjectAction: 'Tokoh berhenti di tepi balkon kaca, membuka helm/penutup dan menatap cahaya besar yang menyala di horizon',
        setting: 'Rooftop kaca tinggi menghadap pusat kota terang',
        cameraMotionId: 'hero_orbit_360',
        motionSpeed: 'measured',
        shotSize: 'cu',
        cameraAngle: 'low_hero',
        transition: 'match_cut',
        audioDetail: 'Swelling orchestral synth climax, heavy rain softening into wind',
        referenceMediaIds: []
      },
      {
        stage: 'closing',
        title: 'Ending Tenang',
        durationSec: 10,
        subjectAction: 'Siluet tokoh berdiri damai memandang fajar pertama menembus awan di atas kota',
        setting: 'Balkon tinggi saat langit berubah biru keemasan',
        cameraMotionId: 'dolly_out_reveal',
        motionSpeed: 'subtle',
        shotSize: 'wide',
        cameraAngle: 'eye_level',
        transition: 'fade_black',
        audioDetail: 'Soft piano echo fading into gentle morning breeze',
        referenceMediaIds: []
      }
    ]
  },
  {
    id: 'viral_reels_916',
    title: 'Reels / TikTok 9:16',
    badge: '3 Adegan · 23d',
    subtitle: 'Hook Cepat → Proses Dinamis → Reveal Akhir',
    aspectRatio: '9:16',
    audioMode: 'synced_foley',
    storySummary:
      'Format vertikal cepat untuk sosial media: 5 detik pertama mencuri perhatian, bagian tengah penuh energi visual, ditutup hasil akhir yang memuaskan.',
    visualStyle: {
      cameraRig: 'kodak_35mm_500t',
      lensFocal: '50mm',
      aperture: 'f/1.4',
      lighting: 'golden_hour',
      atmosphere: ['gentle_wind', 'lens_halation'],
      consistencyRules: 'Jaga pencahayaan hangat sore hari dan subjek utama tetap berada di area aman tengah layar vertikal 9:16.',
      negativeRules: 'cropping kepala, blur berlebihan, watermark, objek mengganggu'
    },
    scenes: [
      {
        stage: 'opening',
        title: 'Hook 5 Detik Pertama',
        durationSec: 5,
        subjectAction: 'Subjek menoleh cepat ke kamera dengan gerakan ekspresif dan energi tinggi',
        setting: 'Jalanan kota estetik bermandikan sinar matahari sore keemasan',
        cameraMotionId: 'crash_zoom',
        motionSpeed: 'dynamic',
        shotSize: 'medium',
        cameraAngle: 'eye_level',
        transition: 'whip_pan',
        audioDetail: 'Punchy kinetic whoosh and upbeat street ambience',
        referenceMediaIds: []
      },
      {
        stage: 'buildup',
        title: 'Proses / Aksi Dinamis',
        durationSec: 10,
        subjectAction: 'Rangkaian gerakan penuh percaya diri melewati sudut-sudut visual yang menarik',
        setting: 'Teras kafe terbuka dengan latar arsitektur kota klasik',
        cameraMotionId: 'lateral_tracking',
        motionSpeed: 'dynamic',
        shotSize: 'medium_wide',
        cameraAngle: 'low_hero',
        transition: 'match_cut',
        audioDetail: 'Crisp natural footsteps, breezy city warmth',
        referenceMediaIds: []
      },
      {
        stage: 'closing',
        title: 'Reveal Akhir Memuaskan',
        durationSec: 8,
        subjectAction: 'Berhenti dalam pose akhir yang bersih dan ikonik sambil tersenyum natural ke lensa',
        setting: 'Latar bokeh keemasan terang dengan siluet bersih',
        cameraMotionId: 'slow_dolly_in',
        motionSpeed: 'subtle',
        shotSize: 'cu',
        cameraAngle: 'eye_level',
        transition: 'fade_black',
        audioDetail: 'Warm subtle chime and gentle exhale',
        referenceMediaIds: []
      }
    ]
  },
  {
    id: 'character_showcase',
    title: 'Showcase Karakter & Fashion',
    badge: '3 Adegan · 26d',
    subtitle: 'Wide Intro → Tracking Walk → Close-Up Konsisten',
    aspectRatio: '9:16',
    audioMode: 'cinematic_score',
    storySummary:
      'Menampilkan karakter atau outfit yang sama persis dari sudut lebar, gerakan berjalan, hingga potret close-up memakai gambar referensi konsisten.',
    visualStyle: {
      cameraRig: 'arri_alexa35',
      lensFocal: '50mm',
      aperture: 'f/2.8',
      lighting: 'overcast_diffused',
      atmosphere: ['gentle_wind'],
      consistencyRules: 'Wajah, gaya rambut, potongan pakaian, dan aksesori wajib mengikuti gambar referensi @Asset01 tanpa berubah.',
      negativeRules: 'wajah berbeda antar adegan, warna baju berubah, watermark'
    },
    scenes: [
      {
        stage: 'opening',
        title: 'Wide Intro Karakter',
        durationSec: 8,
        subjectAction: 'Karakter berdiri di ruang arsitektur minimalis lalu mulai melangkah maju',
        setting: 'Galeri beton bersih dengan cahaya jendela lembut',
        cameraMotionId: 'slow_pan',
        motionSpeed: 'subtle',
        shotSize: 'wide',
        cameraAngle: 'eye_level',
        transition: 'clean_cut',
        audioDetail: 'Soft minimalist editorial bass pulse',
        referenceMediaIds: []
      },
      {
        stage: 'buildup',
        title: 'Tracking Walk Detail Outfit',
        durationSec: 10,
        subjectAction: 'Karakter berjalan santai sehingga tekstur kain dan detail outfit bergerak alami',
        setting: 'Koridor panjang dengan garis perspektif simetris',
        cameraMotionId: 'steadicam_follow',
        motionSpeed: 'measured',
        shotSize: 'medium',
        cameraAngle: 'low_hero',
        transition: 'clean_cut',
        audioDetail: 'Rhythmic footsteps on polished floor and fabric rustle',
        referenceMediaIds: []
      },
      {
        stage: 'closing',
        title: 'Hero Portrait Close-Up',
        durationSec: 8,
        subjectAction: 'Tatapan tenang ke kamera dengan rambut bergerak lembut terkena angin',
        setting: 'Latar blur lembut bernuansa netral elegan',
        cameraMotionId: 'rack_focus',
        motionSpeed: 'subtle',
        shotSize: 'cu',
        cameraAngle: 'eye_level',
        transition: 'fade_black',
        audioDetail: 'Airy closing chord',
        referenceMediaIds: []
      }
    ]
  },
  {
    id: 'docu_narrative',
    title: 'Cerita Dokumenter & Edukasi',
    badge: '3 Adegan · 35d',
    subtitle: 'Pembuka Atmosfer → Inti Cerita → Resolusi',
    aspectRatio: '16:9',
    audioMode: 'dialogue_scene',
    storySummary:
      'Gaya storytelling tenang dan menyentuh: membuka suasana ruang kerja/lokasi, memperlihatkan keahlian manusia di inti cerita, dan menutup dengan refleksi hangat.',
    visualStyle: {
      cameraRig: 'imax_70mm',
      lensFocal: '35mm',
      aperture: 'f/2.8',
      lighting: 'volumetric_godrays',
      atmosphere: ['dust_motes', 'lens_halation'],
      consistencyRules: 'Tone warna dokumenter hangat alami, tekstur kulit jujur, tanpa efek sci-fi atau warna neon berlebihan.',
      negativeRules: 'terlalu sintetis, teks acak, watermark'
    },
    scenes: [
      {
        stage: 'opening',
        title: 'Atmosfer Pembuka',
        durationSec: 10,
        subjectAction: 'Sinar matahari pagi menembus debu tipis di atas meja kerja penuh perkakas klasik',
        setting: 'Bengkel kerajinan kayu tua yang hangat dan tenang',
        cameraMotionId: 'slow_dolly_in',
        motionSpeed: 'subtle',
        shotSize: 'wide',
        cameraAngle: 'high_editorial',
        transition: 'dissolve',
        audioDetail: 'Quiet morning ambience, birds outside distant window',
        referenceMediaIds: []
      },
      {
        stage: 'buildup',
        title: 'Inti Keahlian Tangan',
        durationSec: 15,
        subjectAction: 'Pengrajin fokus merakit bagian detail dengan kedua tangan secara presisi dan penuh kesabaran',
        setting: 'Close-up meja kerja dengan cahaya samping hangat',
        cameraMotionId: 'handheld_docu',
        motionSpeed: 'subtle',
        shotSize: 'medium',
        cameraAngle: 'over_shoulder',
        transition: 'clean_cut',
        audioDetail: 'Natural tool clicks and calm narrative voice-over pace',
        referenceMediaIds: []
      },
      {
        stage: 'closing',
        title: 'Resolusi & Senyum Akhir',
        durationSec: 10,
        subjectAction: 'Karya selesai diletakkan rapi, sang pengrajin tersenyum puas memandangnya',
        setting: 'Sudut bengkel bermandikan cahaya sore keemasan',
        cameraMotionId: 'dolly_out_reveal',
        motionSpeed: 'subtle',
        shotSize: 'medium',
        cameraAngle: 'eye_level',
        transition: 'fade_black',
        audioDetail: 'Warm acoustic swell fading out cleanly',
        referenceMediaIds: []
      }
    ]
  }
]

export function instantiateTemplateScenes(template: WorkflowTemplate): WorkflowScene[] {
  return template.scenes.map((s, idx) => ({
    ...s,
    id: `sc-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`
  }))
}

export type SceneCameraFields = {
  cameraMotionId: string
  motionSpeed: MotionSpeed
  shotSize: ShotSizeId
  cameraAngle: CameraAngleId
}
