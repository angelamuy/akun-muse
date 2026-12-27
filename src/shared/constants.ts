export const DEFAULT_MUSE_URL = 'https://muse.ai'

/** Warna avatar yang disarankan (hex). Pengguna tetap bisa memilih warna lain. */
export const AVATAR_COLORS = [
  '#6366F1', // Indigo
  '#10B981', // Emerald
  '#F59E0B', // Amber
  '#F43F5E', // Rose
  '#0EA5E9', // Sky
  '#8B5CF6', // Violet
  '#EC4899', // Pink
  '#14B8A6', // Teal
  '#F97316', // Orange
  '#64748B' // Slate
] as const

export const DEFAULT_HIBERNATE_MINUTES = 30
export const DEFAULT_MAX_ACTIVE_VIEWS = 5
export const MIN_HIBERNATE_MINUTES = 1
export const MAX_HIBERNATE_MINUTES = 24 * 60
export const MIN_ACTIVE_VIEWS = 2
export const MAX_ACTIVE_VIEWS = 15

/** Interval timer auto-hibernate di Main Process (ms). */
export const HIBERNATE_TICK_MS = 60_000
/** Interval pembaruan teks waktu relatif di Renderer (ms). */
export const RELATIVE_TIME_TICK_MS = 30_000

/** Ukuran popup OAuth. */
export const OAUTH_POPUP_WIDTH = 500
export const OAUTH_POPUP_HEIGHT = 680

/** Dimensi jendela utama. */
export const MAIN_WINDOW_WIDTH = 1360
export const MAIN_WINDOW_HEIGHT = 860
export const MAIN_WINDOW_MIN_WIDTH = 980
export const MAIN_WINDOW_MIN_HEIGHT = 620

/** Tinggi bilah kontrol atas (px) — dipakai juga untuk offset viewport. */
export const TOP_STRIP_HEIGHT = 36

/** Nama file penyimpanan di dalam userData. */
export const WORKSPACE_FILE = 'workspace-data.json'
export const PARTITIONS_DIR = 'Partitions'

/** Domain yang diizinkan terbuka sebagai popup OAuth di dalam aplikasi. */
export const AUTH_POPUP_HOSTS = [
  'accounts.google.com',
  'accounts.youtube.com',
  'appleid.apple.com',
  'idmsa.apple.com',
  'apple.com',
  'google.com',
  'gstatic.com',
  'googleusercontent.com'
]

export const ZOOM_STEPS = [0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3]
export const MIN_ZOOM = 0.5
export const MAX_ZOOM = 3

export function clampZoom(z: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(z * 100) / 100))
}

/** Inisial 1–2 huruf otomatis dari nama akun. */
export function deriveAvatarText(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[1][0]).toUpperCase()
}

/** Warna avatar deterministik berdasarkan nama (jika pengguna tidak memilih). */
export function deriveAvatarColor(name: string): string {
  let hash = 0
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0
  return AVATAR_COLORS[hash % AVATAR_COLORS.length]
}
