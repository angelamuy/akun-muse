import { AUTH_POPUP_HOSTS } from './constants'

/** Host `muse.ai` (termasuk subdomain) atau domain auth OAuth yang diizinkan. */
export function isAuthOrMuseUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl)
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false
    const host = u.hostname.toLowerCase()
    if (host === 'muse.ai' || host.endsWith('.muse.ai')) return true
    return AUTH_POPUP_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))
  } catch {
    return false
  }
}

/** URL yang diizinkan membuka popup in-app (termasuk `about:blank` untuk SDK OAuth). */
export function isAllowedPopupUrl(rawUrl: string): boolean {
  if (rawUrl === '' || rawUrl === 'about:blank') return true
  return isAuthOrMuseUrl(rawUrl)
}

/** URL eksternal aman untuk diteruskan ke `shell.openExternal()`. */
export function isAllowedExternalUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl)
    return u.protocol === 'https:' || u.protocol === 'http:' || u.protocol === 'mailto:'
  } catch {
    return false
  }
}

/** URL aman untuk navigasi di dalam popup OAuth (izinkan redirect SSO/2FA HTTPS/HTTP). */
export function isHttpOrBlankUrl(rawUrl: string): boolean {
  if (rawUrl === 'about:blank') return true
  try {
    const u = new URL(rawUrl)
    return u.protocol === 'https:' || u.protocol === 'http:'
  } catch {
    return false
  }
}
