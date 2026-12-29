export const APP_VERSION = '2.0.0-preview.1'
export const SCHEMA_VERSION = 1
export const DEFAULT_MUSE_URL = 'https://muse.ai'

/** Batas grup tunggal (PRD AK-01, AK-02). */
export const MAX_PROFILES = 20
export const MIN_ALIAS_LEN = 1
export const MAX_ALIAS_LEN = 50

/** Masa berlaku bukti positif READY (PRD DS-05). */
export const READY_TTL_MS = 30 * 60_000

/** Parameter estimasi reset (PRD KU-05). */
export const ESTIMATE_MAX_OBSERVATION_GAP_MS = 15 * 60_000
export const ESTIMATE_MIN_SAMPLES = 5
export const ESTIMATE_MAX_DISPERSION_MS = 30 * 60_000

/** Pengendalian beban sistem (PRD PF-01). */
export const RESOURCE_SAMPLE_MS = 5_000
export const GIB = 1024 ** 3
export const RAM_PRESSURED_GIB = 1.25
export const RAM_CRITICAL_GIB = 0.75
export const RAM_RECOVERY_GIB = 1.75
export const CPU_PRESSURED_PCT = 70
export const CPU_RECOVERY_PCT = 50
export const RECOVERY_STABLE_SECONDS = 30

/** Interval pembaruan bersyarat (PRD PF-02). */
export const JOB_POLL_MS = 60_000
export const ACTIVE_QUOTA_POLL_MS = 10 * 60_000
export const BACKGROUND_QUOTA_POLL_MS = 30 * 60_000
export const BACKGROUND_GAP_MS = 15_000
export const READ_TIMEOUT_MS = 30_000
export const BACKOFF_MINUTES = [1, 5, 15, 60] as const

/** Ambang ruang SSD desimal (PRD MD-02, NF-05). */
export const DISK_WARN_BYTES = 15_000_000_000
export const DISK_RECOVER_BYTES = 17_000_000_000

/** Retensi data (PRD DT-01). */
export const RETENTION_DETAILS_DAYS = 90
export const RETENTION_LOGS_DAYS = 14

/** Cadangan otomatis (PRD BK-02). */
export const AUTO_BACKUP_INTERVAL_MS = 24 * 60 * 60_000
export const AUTO_BACKUP_KEEP_COUNT = 7

/** Notifikasi offline (PRD NT-01). */
export const OFFLINE_NOTIFY_MS = 5 * 60_000

/** Interval pembaruan waktu relatif & hitung mundur di UI (ms). */
export const RELATIVE_TIME_TICK_MS = 30_000
export const COUNTDOWN_TICK_MS = 1_000

/** Warna avatar yang disarankan (hex). */
export const AVATAR_COLORS = [
  '#0064E0', // Meta Blue
  '#6366F1', // Indigo
  '#8B5CF6', // Muse Violet
  '#10B981', // Emerald
  '#0EA5E9', // Sky
  '#F59E0B', // Amber
  '#F43F5E', // Rose
  '#EC4899', // Pink
  '#14B8A6', // Teal
  '#64748B' // Slate
] as const

/** Pilihan ikon profil (PRD AK-06). */
export const PROFILE_ICONS = [
  'initials',
  'video',
  'film',
  'sparkles',
  'clapperboard',
  'camera',
  'tv',
  'wand',
  'layers',
  'briefcase'
] as const

export type ProfileIconName = (typeof PROFILE_ICONS)[number]

/** Ukuran popup OAuth. */
export const OAUTH_POPUP_WIDTH = 500
export const OAUTH_POPUP_HEIGHT = 680

/** Dimensi jendela utama (diuji di 1366×768 100% & 125%). */
export const MAIN_WINDOW_WIDTH = 1360
export const MAIN_WINDOW_HEIGHT = 760
export const MAIN_WINDOW_MIN_WIDTH = 980
export const MAIN_WINDOW_MIN_HEIGHT = 600

/** Tinggi bilah kontrol atas (px). */
export const TOP_STRIP_HEIGHT = 44

/** Nama folder data di %LOCALAPPDATA% (terpisah dari versi lama %APPDATA%). */
export const DATA_ROOT_NAME = 'Akun Muse'
export const DATA_VERSION_DIR = 'v2'
export const LEGACY_WORKSPACE_FILE = 'workspace-data.json'

/** Domain yang diizinkan terbuka sebagai popup OAuth di dalam aplikasi. */
export const AUTH_POPUP_HOSTS = [
  'accounts.google.com',
  'accounts.youtube.com',
  'appleid.apple.com',
  'idmsa.apple.com',
  'iforgot.apple.com'
]

export const ZOOM_STEPS = [0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3]
export const MIN_ZOOM = 0.5
export const MAX_ZOOM = 3

export function clampZoom(z: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(z * 100) / 100))
}

/** Inisial 1–2 huruf otomatis dari alias akun. */
export function deriveAvatarText(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[1][0]).toUpperCase()
}

/** Warna avatar deterministik berdasarkan alias. */
export function deriveAvatarColor(name: string): string {
  let hash = 0
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0
  return AVATAR_COLORS[hash % AVATAR_COLORS.length]
}
