import { useEffect, useRef } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  Home,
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
  const hibernateAllInactive = useAppStore((s) => s.hibernateAllInactive)
  const toggleTheme = useAppStore((s) => s.toggleTheme)
  const toggleSidebarCompact = useAppStore((s) => s.toggleSidebarCompact)
  const showToast = useAppStore((s) => s.showToast)
  const isDark = useAppStore((s) => s.isDark)

  const profile = data.profiles.find((p) => p.id === activeProfileId) ?? null
  const rt = activeProfileId ? runtime[activeProfileId] : undefined
  const zoom = profile?.zoomFactor ?? 1
  const url = rt?.currentUrl || profile?.lastUrl || data.settings.baseUrl
  const hasView = !!profile && !!rt && rt.state !== 'sleeping'

  const stripRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    // Bilah kontrol atas selalu 36px (TOP_STRIP_HEIGHT).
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

  const copyUrl = async (): Promise<void> => {
    if (!url) return
    try {
      await navigator.clipboard.writeText(url)
      showToast('URL disalin ke clipboard', 'success')
    } catch {
      showToast('Gagal menyalin URL', 'error')
    }
  }

  const btn =
    'flex h-7 w-7 items-center justify-center rounded-lg transition-colors hover:bg-[var(--card-hover)] disabled:opacity-35 disabled:hover:bg-transparent'

  return (
    <div
      ref={stripRef}
      className="flex shrink-0 items-center gap-1 border-b px-2"
      style={{ background: 'var(--bg)', borderColor: 'var(--border)', height: TOP_STRIP_HEIGHT }}
    >
      <button type="button" title="Tampilkan/sembunyikan sidebar (Ctrl+B)" onClick={() => void toggleSidebarCompact()} className={btn} style={{ color: 'var(--text-muted)' }}>
        {data.settings.sidebarCompact ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
      </button>

      <div className="mx-1 h-4 w-px" style={{ background: 'var(--border)' }} />

      <button type="button" title="Kembali" disabled={!hasView || !rt?.canGoBack} onClick={() => navigate('back')} className={btn} style={{ color: 'var(--text)' }}>
        <ArrowLeft size={15} />
      </button>
      <button type="button" title="Maju" disabled={!hasView || !rt?.canGoForward} onClick={() => navigate('forward')} className={btn} style={{ color: 'var(--text)' }}>
        <ArrowRight size={15} />
      </button>
      <button type="button" title="Muat ulang (Ctrl+R)" disabled={!hasView} onClick={() => navigate('reload')} className={btn} style={{ color: 'var(--text)' }}>
        <RotateCw size={14} className={rt?.state === 'loading' ? 'animate-spin' : ''} />
      </button>
      <button type="button" title="Beranda muse.ai" disabled={!hasView} onClick={() => navigate('home')} className={btn} style={{ color: 'var(--text)' }}>
        <Home size={15} />
      </button>

      {/* URL aktif (hanya-baca) + salin */}
      <div
        className="mx-2 flex h-7 min-w-0 flex-1 items-center gap-1.5 rounded-lg border px-2.5"
        style={{ background: 'var(--sidebar)', borderColor: 'var(--border)' }}
      >
        <span className="shrink-0 text-[10px] font-semibold" style={{ color: url.startsWith('https://') ? 'var(--online)' : 'var(--text-muted)' }} title={url.startsWith('https://') ? 'Koneksi aman (HTTPS)' : 'Tidak aman'}>
          {url.startsWith('https://') ? '🔒' : '⚠'}
        </span>
        <span className="truncate text-[12px] tabular-nums" style={{ color: 'var(--text-muted)' }} title={url}>
          {profile ? stripUrl(url) : 'Belum ada akun aktif'}
        </span>
        <button
          type="button"
          title="Salin URL"
          disabled={!profile}
          onClick={() => void copyUrl()}
          className="ml-auto flex h-5 w-5 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-[var(--card-hover)] disabled:opacity-35"
          style={{ color: 'var(--text-muted)' }}
        >
          <Copy size={12} />
        </button>
      </div>

      {/* Zoom */}
      <div className="flex items-center gap-0.5">
        <button type="button" title="Perkecil" disabled={!hasView} onClick={() => changeZoom(-1)} className={btn} style={{ color: 'var(--text)' }}>
          <Minus size={14} />
        </button>
        <span className="w-11 text-center text-[11.5px] font-medium tabular-nums" style={{ color: 'var(--text-muted)' }}>
          {Math.round(zoom * 100)}%
        </span>
        <button type="button" title="Perbesar" disabled={!hasView} onClick={() => changeZoom(1)} className={btn} style={{ color: 'var(--text)' }}>
          <Plus size={14} />
        </button>
      </div>

      <div className="mx-1 h-4 w-px" style={{ background: 'var(--border)' }} />

      <button
        type="button"
        title="Tidurkan akun lain (Ctrl+Shift+H)"
        onClick={() => void hibernateAllInactive()}
        className="flex h-7 items-center gap-1.5 rounded-lg px-2 text-[11.5px] font-medium transition-colors hover:bg-[var(--card-hover)]"
        style={{ color: 'var(--text-muted)' }}
      >
        <Moon size={14} />
        <span className="hidden lg:inline">Zz</span>
      </button>

      <button
        type="button"
        title={isDark ? 'Ganti ke tema terang' : 'Ganti ke tema gelap'}
        onClick={() => void toggleTheme()}
        className={btn}
        style={{ color: 'var(--text-muted)' }}
      >
        {isDark ? <Sun size={15} /> : <Moon size={15} />}
      </button>
    </div>
  )
}
