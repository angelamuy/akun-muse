export const APP_VERSION = '3.2.0'
export const SCHEMA_VERSION = 3

export const DEFAULT_MUSE_URL = 'https://muse.ai'
export const OAUTH_POPUP_WIDTH = 520
export const OAUTH_POPUP_HEIGHT = 680
export const RELATIVE_TIME_TICK_MS = 60_000
export const AUTH_POPUP_HOSTS = [
  'accounts.google.com',
  'accounts.youtube.com',
  'appleid.apple.com',
  'idmsa.apple.com',
  'iforgot.apple.com',
  'login.microsoftonline.com',
  'github.com',
  'facebook.com',
  'www.facebook.com',
  'muse.ai',
  'www.muse.ai'
] as const

export const MAX_PROFILES = 20
export const MIN_ALIAS_LEN = 1
export const MAX_ALIAS_LEN = 50
export const MAX_PROJECT_NAME_LEN = 60
export const MAX_SHOT_TITLE_LEN = 80
export const MAX_PROMPT_LEN = 4000

/** Batas minimal ruang kosong disk sebelum unduhan/impor baru dihentikan (256 MB). */
export const MIN_FREE_DISK_BYTES = 256 * 1024 * 1024

/** Interval sampling RAM/CPU/Disk untuk kontrol beban ringan. */
export const RESOURCE_SAMPLE_MS = 5_000
export const RAM_PRESSURED_GIB = 1.25
export const RAM_CRITICAL_GIB = 0.75
export const RAM_RECOVERY_GIB = 1.75
export const CPU_PRESSURED_PCT = 70
export const CPU_RECOVERY_PCT = 50
export const RECOVERY_STABLE_SECONDS = 30

/** Rotasi cadangan & log. */
export const AUTO_BACKUP_INTERVAL_MS = 24 * 60 * 60 * 1000
export const AUTO_BACKUP_KEEP_COUNT = 7
export const LOG_RETENTION_DAYS = 14

export const GIB = 1024 * 1024 * 1024

export const ZOOM_MIN = 0.5
export const ZOOM_MAX = 2.0
export const ZOOM_STEPS = [0.5, 0.67, 0.75, 0.9, 1.0, 1.1, 1.25, 1.5, 1.75, 2.0] as const

export const SIDEBAR_WIDTH = 228
export const SIDEBAR_COMPACT_WIDTH = 64
export const TOP_STRIP_HEIGHT = 46
export const ASSIST_DOCK_WIDTH = 276
export const MAIN_WINDOW_WIDTH = 1366
export const MAIN_WINDOW_HEIGHT = 768
export const MAIN_WINDOW_MIN_WIDTH = 960
export const MAIN_WINDOW_MIN_HEIGHT = 600

/** Direktori data persisten v2 dipertahankan agar profil & sesi login tetap utuh saat upgrade ke v3.0. */
export const DATA_ROOT_NAME = 'Akun Muse'
export const DATA_VERSION_DIR = 'v2'
export const LEGACY_WORKSPACE_FILE = 'workspace-data.json'

export const ASPECT_RATIOS = ['16:9', '9:16', '1:1', '21:9', '4:3', '3:4'] as const
export type AspectRatio = (typeof ASPECT_RATIOS)[number]

export const DURATIONS = [5, 8, 10, 15, 20, 30] as const
export type ShotDuration = (typeof DURATIONS)[number]

export const COOLDOWN_PRESETS_MINUTES = [60, 180, 360, 720, 1440] as const

export const AVATAR_COLORS = [
  '#4F46E5', // Indigo Cinema
  '#0064E0', // Electric Blue
  '#0EA5E9', // Sky Cyan
  '#0D9468', // Emerald Ready
  '#D97706', // Film Amber
  '#E11D48', // Crimson Tally
  '#7C3AED', // Royal Violet
  '#DB2777', // Magenta Neon
  '#059669', // Mint Green
  '#475569'  // Slate Titanium
] as const

export const PROFILE_ICONS = [
  'initials',
  'sparkles',
  'film',
  'video',
  'star',
  'bolt',
  'palette',
  'globe',
  'briefcase',
  'user'
] as const

export type ProfileIconName = (typeof PROFILE_ICONS)[number]

export function deriveInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return '?'
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return (words[0][0] + words[1][0]).toUpperCase()
}

export function deriveAvatarColor(name: string): string {
  let hash = 0
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0
  }
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length]
}

export function clampZoom(value: number): number {
  if (!Number.isFinite(value)) return 1
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(value * 100) / 100))
}

export function formatRemainingMs(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(totalSec / 3600)
  const m = Math.floor((totalSec % 3600) / 60)
  if (h > 0) return `${h}j ${m}m`
  if (m > 0) return `${m}m`
  return `${totalSec}d`
}
