import { useEffect, useRef } from 'react'
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Copy,
  Home,
  Info,
  Lock,
  Minus,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RotateCw,
  Sun
} from 'lucide-react'
import { clampZoom, TOP_STRIP_HEIGHT, ZOOM_STEPS } from '../../../shared/constants'
import { useAppStore } from '../store/useAppStore'

function stripUrl(raw: string): string {
  if (!raw) return ''
  try {
    const u = new URL(raw)
    const path = u.pathname === '/' ? '' : u.pathname
    return `${u.hostname}${path}${u.search}`
  } catch {
    return raw
  }
}

export function TopControlStrip(): React.JSX.Element {
  const data = useAppStore((s) => s.data)
  const runtime = useAppStore((s) => s.runtime)
  const activeProfileId = useAppStore((s) => s.activeProfileId)
  const activateProfile = useAppStore((s) => s.activateProfile)
  const hibernateAllInactive = useAppStore((s) => s.hibernateAllInactive)
  const toggleTheme = useAppStore((s) => s.toggleTheme)
  const toggleSidebarCompact = useAppStore((s) => s.toggleSidebarCompact)
  const showToast = useAppStore((s) => s.showToast)
  const toast = useAppStore((s) => s.toast)
  const isDark = useAppStore((s) => s.isDark)

  const profile = data.profiles.find((p) => p.id === activeProfileId) ?? null
  const rt = activeProfileId ? runtime[activeProfileId] : undefined
  const zoom = profile?.zoomFactor ?? 1
  const url = rt?.currentUrl || profile?.lastUrl || data.settings.baseUrl
  const hasView = !!profile && !!rt && rt.state !== 'sleeping'
  const isHttps = url.startsWith('https://')

  const stripRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    if (stripRef.current) stripRef.current.style.height = `${TOP_STRIP_HEIGHT}px`
  }, [])

  const navigate = (action: 'back' | 'forward' | 'reload' | 'home'): void => {
    if (!hasView) return
    void window.akunMuse.view.navigate(action)
  }

  const changeZoom = (dir: 1 | -1): void => {
    if (!hasView) return
    const cur = clampZoom(zoom)
    let next = cur
    if (dir > 0) next = ZOOM_STEPS.find((z) => z > cur + 0.001) ?? ZOOM_STEPS[ZOOM_STEPS.length - 1]
    else next = [...ZOOM_STEPS].reverse().find((z) => z < cur - 0.001) ?? ZOOM_STEPS[0]
    void window.akunMuse.view.setZoom(next)
  }

  const resetZoom = (): void => {
    if (!hasView || Math.abs(zoom - 1) < 0.001) return
    void window.akunMuse.view.setZoom(1)
  }

  const copyUrl = async (): Promise<void> => {
    if (!url) return
    try {
      await navigator.clipboard.writeText(url)
      showToast('URL disalin ke clipboard', 'success')
    } catch {
      showToast('Gagal menyalin URL', 'error')
    }
  }

  const iconBtn =
    'flex h-7 w-7 items-center justify-center rounded-full transition-colors hover:bg-[var(--card-hover)] disabled:opacity-35 disabled:hover:bg-transparent'

  return (
    <div
      ref={stripRef}
      className="flex shrink-0 items-center gap-1.5 border-b px-2.5"
      style={{ background: 'var(--surface)', borderColor: 'var(--border)', height: TOP_STRIP_HEIGHT }}
    >
      <button
        type="button"
        title="Lipat/bentangkan sidebar (Ctrl+B)"
        onClick={() => void toggleSidebarCompact()}
        className={iconBtn}
        style={{ color: 'var(--text-muted)' }}
      >
        {data.settings.sidebarCompact ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
      </button>

      <div className="mx-0.5 h-4 w-px" style={{ background: 'var(--border)' }} />

      <div className="flex items-center gap-0.5">
        <button
          type="button"
          title="Kembali"
          disabled={!hasView || !rt?.canGoBack}
          onClick={() => navigate('back')}
          className={iconBtn}
          style={{ color: 'var(--text)' }}
        >
          <ArrowLeft size={15} />
        </button>
        <button
          type="button"
          title="Maju"
          disabled={!hasView || !rt?.canGoForward}
          onClick={() => navigate('forward')}
          className={iconBtn}
          style={{ color: 'var(--text)' }}
        >
          <ArrowRight size={15} />
        </button>
        <button
          type="button"
          title="Muat ulang (Ctrl+R)"
          disabled={!profile}
          onClick={() => {
            if (!profile) return
            if (!hasView) void activateProfile(profile.id)
            else navigate('reload')
          }}
          className={iconBtn}
          style={{ color: 'var(--text)' }}
        >
          <RotateCw size={14} className={rt?.state === 'loading' ? 'animate-spin' : ''} />
        </button>
        <button
          type="button"
          title="Beranda muse.ai"
          disabled={!hasView}
          onClick={() => navigate('home')}
          className={iconBtn}
          style={{ color: 'var(--text)' }}
        >
          <Home size={15} />
        </button>
      </div>

      {/* Capsule URL & Status Pill (Toast inline agar selalu tampil di atas WebContentsView) */}
      <div
        className="mx-1 flex h-8 min-w-0 flex-1 items-center gap-2 rounded-full border px-2.5 transition-colors"
        style={
          toast
            ? {
                background: 'var(--surface-subtle)',
                borderColor:
                  toast.tone === 'error'
                    ? 'var(--danger)'
                    : toast.tone === 'success'
                      ? 'var(--online)'
                      : 'var(--accent)'
              }
            : { background: 'var(--sidebar)', borderColor: 'var(--border)' }
        }
      >
        {toast ? (
          <div
            key={toast.id}
            className="flex min-w-0 flex-1 items-center gap-2 text-[12px] font-medium animate-fade-in"
            style={{
              color:
                toast.tone === 'error'
                  ? 'var(--danger)'
                  : toast.tone === 'success'
                    ? 'var(--online)'
                    : 'var(--text)'
            }}
          >
            {toast.tone === 'success' ? (
              <CheckCircle2 size={14} className="shrink-0" />
            ) : toast.tone === 'error' ? (
              <AlertCircle size={14} className="shrink-0" />
            ) : (
              <Info size={14} className="shrink-0" />
            )}
            <span className="truncate">{toast.message}</span>
          </div>
        ) : (
          <>
            {profile && (
              <>
                <span className="flex max-w-[140px] shrink-0 items-center gap-1.5" title={`Akun aktif: ${profile.name}`}>
                  <span
                    className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[8.5px] font-bold text-white"
                    style={{ background: profile.avatarColor }}
                  >
                    {profile.avatarText.slice(0, 1)}
                  </span>
                  <span className="truncate text-[11.5px] font-semibold" style={{ color: 'var(--text)' }}>
                    {profile.name}
                  </span>
                </span>
                <span className="h-3.5 w-px shrink-0" style={{ background: 'var(--border-strong)' }} />
              </>
            )}

            <span
              className="flex shrink-0 items-center"
              style={{ color: isHttps ? 'var(--online)' : 'var(--text-muted)' }}
              title={isHttps ? 'Koneksi aman (HTTPS)' : 'Koneksi tidak terenkripsi'}
            >
              {isHttps ? <Lock size={12} /> : <AlertTriangle size={12} />}
            </span>
            <span className="truncate text-[12px] tabular-nums" style={{ color: 'var(--text-muted)' }} title={url}>
              {profile ? stripUrl(url) : 'Pilih atau tambahkan akun untuk memulai'}
            </span>
            <button
              type="button"
              title="Salin URL"
              disabled={!profile}
              onClick={() => void copyUrl()}
              className="ml-auto flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-[var(--card-hover)] disabled:opacity-35"
              style={{ color: 'var(--text-muted)' }}
            >
              <Copy size={12} />
            </button>
          </>
        )}
      </div>

      {/* Capsule Zoom Controls */}
      <div
        className="flex h-7 items-center rounded-full border px-0.5"
        style={{ background: 'var(--sidebar)', borderColor: 'var(--border)' }}
      >
        <button
          type="button"
          title="Perkecil"
          disabled={!hasView}
          onClick={() => changeZoom(-1)}
          className="flex h-6 w-6 items-center justify-center rounded-full transition-colors hover:bg-[var(--card-hover)] disabled:opacity-35 disabled:hover:bg-transparent"
          style={{ color: 'var(--text)' }}
        >
          <Minus size={12} />
        </button>
        <button
          type="button"
          disabled={!hasView}
          title={Math.abs(zoom - 1) >= 0.001 ? 'Klik untuk reset zoom ke 100%' : 'Zoom saat ini 100%'}
          onClick={resetZoom}
          className="h-6 min-w-[42px] rounded-full px-1 text-center text-[11px] font-semibold tabular-nums transition-colors hover:bg-[var(--card-hover)] disabled:opacity-45 disabled:hover:bg-transparent"
          style={{ color: Math.abs(zoom - 1) >= 0.001 ? 'var(--accent)' : 'var(--text-muted)' }}
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          type="button"
          title="Perbesar"
          disabled={!hasView}
          onClick={() => changeZoom(1)}
          className="flex h-6 w-6 items-center justify-center rounded-full transition-colors hover:bg-[var(--card-hover)] disabled:opacity-35 disabled:hover:bg-transparent"
          style={{ color: 'var(--text)' }}
        >
          <Plus size={12} />
        </button>
      </div>

      {/* Hibernate others pill */}
      <button
        type="button"
        title="Tidurkan semua akun lain untuk bebaskan RAM (Ctrl+Shift+H)"
        onClick={() => void hibernateAllInactive()}
        className="flex h-7 items-center justify-center rounded-full border px-2.5 text-[11px] font-bold tracking-tight transition-colors hover:bg-[var(--card-hover)]"
        style={{ background: 'var(--sidebar)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}
      >
        Zz
      </button>

      {/* Theme toggle */}
      <button
        type="button"
        title={isDark ? 'Ganti ke tema terang' : 'Ganti ke tema gelap'}
        onClick={() => void toggleTheme()}
        className={iconBtn}
        style={{ color: 'var(--text-muted)' }}
      >
        {isDark ? <Sun size={15} /> : <Moon size={15} />}
      </button>
    </div>
  )
}
