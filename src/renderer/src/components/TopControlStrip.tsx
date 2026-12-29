import { useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clapperboard,
  Clock,
  Home,
  Lock,
  Minus,
  PanelLeft,
  Plus,
  Radio,
  RotateCw
} from 'lucide-react'
import { clampZoom, COOLDOWN_PRESETS_MINUTES, TOP_STRIP_HEIGHT, ZOOM_STEPS } from '../../../shared/constants'
import { pickBestAccountForShot } from '../../../shared/cinema-compiler'
import { useAppStore } from '../store/useAppStore'
import { ProfileAvatar } from './ProfileIcon'

export function TopControlStrip(): React.JSX.Element {
  const snap = useAppStore((s) => s.snap)
  const selectedProfileId = useAppStore((s) => s.selectedProfileId)
  const selectedShotId = useAppStore((s) => s.selectedShotId)
  const navigate = useAppStore((s) => s.navigate)
  const updateSettings = useAppStore((s) => s.updateSettings)
  const showToast = useAppStore((s) => s.showToast)

  const [cooldownMenuOpen, setCooldownMenuOpen] = useState(false)

  const profile = snap.profiles.find((p) => p.id === selectedProfileId) ?? null
  const rt = selectedProfileId ? snap.runtime[selectedProfileId] : undefined
  const zoom = profile?.zoomFactor ?? 1
  const url = rt?.currentUrl || profile?.lastUrl || snap.settings.baseUrl
  const dockOpen = snap.settings.assistDockOpen

  const doNav = (action: 'back' | 'forward' | 'reload' | 'home'): void => {
    void window.akunMuse.view.navigate(action)
  }

  const changeZoom = (dir: 1 | -1): void => {
    const cur = clampZoom(zoom)
    const next =
      dir > 0
        ? (ZOOM_STEPS.find((z) => z > cur + 0.001) ?? ZOOM_STEPS[ZOOM_STEPS.length - 1])
        : ([...ZOOM_STEPS].reverse().find((z) => z < cur - 0.001) ?? ZOOM_STEPS[0])
    void window.akunMuse.view.setZoom(next)
  }

  const toggleRendering = async (): Promise<void> => {
    if (!profile) return
    const next = !(rt?.isRendering ?? false)
    await window.akunMuse.view.setRendering(profile.id, next, next ? (rt?.activeShotId ?? selectedShotId) : rt?.activeShotId)
    showToast(
      next
        ? `“${profile.alias}” ditandai sedang render (tetap hidup saat pindah akun).`
        : `Tanda render dimatikan untuk “${profile.alias}”.`,
      'info'
    )
  }

  const applyCooldown = async (minutes: number | null, switchToReady = false): Promise<void> => {
    if (!profile) return
    setCooldownMenuOpen(false)
    const until = minutes ? Date.now() + minutes * 60_000 : null
    await window.akunMuse.profiles.setCooldown(
      profile.id,
      until,
      minutes ? `Limit (${minutes >= 60 ? `${minutes / 60} jam` : `${minutes}m`})` : null
    )
    if (switchToReady && minutes) {
      const others = snap.profiles.filter((p) => p.id !== profile.id)
      const nextAcc = pickBestAccountForShot(others, snap.runtime, null)
      if (nextAcc) {
        if (selectedShotId) {
          await window.akunMuse.studio.launchShotInMuse({ shotId: selectedShotId, profileId: nextAcc.id })
        } else {
          await navigate('muse', { profileId: nextAcc.id })
        }
        return
      }
      showToast(`“${profile.alias}” masuk cooldown. Tidak ada akun siap lain.`, 'info')
      return
    }
    showToast(
      minutes ? `“${profile.alias}” ditandai cooldown ${minutes / 60} jam.` : `“${profile.alias}” kembali Siap.`,
      'success'
    )
  }

  const markAuthenticated = async (): Promise<void> => {
    if (!profile) return
    await window.akunMuse.profiles.setAuthState(profile.id, 'authenticated')
    showToast(`Status “${profile.alias}” ditandai sudah login`, 'success')
  }

  const btn =
    'flex h-7 w-7 items-center justify-center rounded-full hover:bg-[var(--card-hover)] disabled:opacity-35'

  return (
    <div
      className="relative z-20 flex shrink-0 items-center gap-1.5 border-b px-2.5"
      style={{ background: 'var(--surface)', borderColor: 'var(--border)', height: TOP_STRIP_HEIGHT }}
    >
      {/* Toggle Studio Assist Dock */}
      <button
        type="button"
        onClick={() => void updateSettings({ assistDockOpen: !dockOpen })}
        className="flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[11.5px] font-semibold"
        style={
          dockOpen
            ? { background: 'var(--accent-soft)', borderColor: 'var(--accent)', color: 'var(--accent)' }
            : { borderColor: 'var(--border)', color: 'var(--text-muted)' }
        }
        title="Tampilkan / sembunyikan Dock Studio"
      >
        <PanelLeft size={13} />
        <span className="hidden lg:inline">Dock</span>
      </button>

      <button
        type="button"
        onClick={() => void navigate('studio')}
        className="flex h-7 shrink-0 items-center gap-1 rounded-full border px-2.5 text-[11.5px] font-medium hover:bg-[var(--card-hover)]"
        style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
      >
        <Clapperboard size={13} />
        <span className="hidden xl:inline">Studio</span>
      </button>

      <div className="mx-0.5 h-4 w-px" style={{ background: 'var(--border)' }} />

      <button type="button" aria-label="Kembali" disabled={!rt?.canGoBack} onClick={() => doNav('back')} className={btn}>
        <ArrowLeft size={14} />
      </button>
      <button type="button" aria-label="Maju" disabled={!rt?.canGoForward} onClick={() => doNav('forward')} className={btn}>
        <ArrowRight size={14} />
      </button>
      <button type="button" aria-label="Muat ulang" onClick={() => doNav('reload')} className={btn}>
        <RotateCw size={14} className={rt?.pageState === 'loading' ? 'animate-pulse-dot' : ''} />
      </button>
      <button type="button" aria-label="Beranda" onClick={() => doNav('home')} className={btn}>
        <Home size={14} />
      </button>

      {/* Active Account & URL Bar */}
      <div
        className="mx-1 flex h-8 min-w-0 flex-1 items-center gap-2 rounded-full border px-2.5"
        style={{ background: 'var(--sidebar)', borderColor: 'var(--border)' }}
      >
        {profile && (
          <>
            <ProfileAvatar alias={profile.alias} color={profile.avatarColor} icon={profile.icon} size={18} />
            <span className="max-w-[120px] shrink-0 truncate text-[12px] font-semibold">{profile.alias}</span>
            <span className="h-3.5 w-px shrink-0" style={{ background: 'var(--border-strong)' }} />
          </>
        )}
        <Lock size={12} className="shrink-0" style={{ color: 'var(--online)' }} />
        <span className="truncate text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }} title={url}>
          {url}
        </span>
      </div>

      {/* Quick Tandai Login */}
      {profile && profile.authState !== 'authenticated' && (
        <button
          type="button"
          onClick={() => void markAuthenticated()}
          className="flex h-7 shrink-0 items-center gap-1 rounded-full border px-2.5 text-[11px] font-semibold"
          style={{ borderColor: 'var(--online)', background: 'var(--online-soft)', color: 'var(--online)' }}
        >
          <CheckCircle2 size={13} />
          <span>Tandai Login</span>
        </button>
      )}

      {/* Sedang Render (Tahan Hidup) */}
      {profile && (
        <button
          type="button"
          aria-pressed={Boolean(rt?.isRendering)}
          onClick={() => void toggleRendering()}
          className="flex h-7 shrink-0 items-center gap-1 rounded-full border px-2.5 text-[11px] font-semibold"
          style={
            rt?.isRendering
              ? { background: 'var(--accent-soft)', borderColor: 'var(--accent)', color: 'var(--accent)' }
              : { borderColor: 'var(--border)', color: 'var(--text-muted)' }
          }
          title="Tandai akun sedang render video agar halaman tidak ditidurkan saat Anda pindah ke akun lain"
        >
          <Radio size={12} className={rt?.isRendering ? 'animate-pulse-dot' : ''} />
          <span className="hidden lg:inline">{rt?.isRendering ? 'Render Aktif' : 'Tahan Render'}</span>
        </button>
      )}

      {/* Cooldown / Limit Dropdown */}
      {profile && (
        <div className="relative">
          <button
            type="button"
            onClick={() => setCooldownMenuOpen((o) => !o)}
            className="flex h-7 shrink-0 items-center gap-1 rounded-full border px-2.5 text-[11px] font-semibold hover:bg-[var(--card-hover)]"
            style={
              profile.cooldownUntilUtc && profile.cooldownUntilUtc > Date.now()
                ? { background: 'var(--warn-soft)', borderColor: 'var(--warn)', color: 'var(--warn)' }
                : { borderColor: 'var(--border)', color: 'var(--text)' }
            }
          >
            <Clock size={12} />
            <span className="hidden lg:inline">Akun Limit</span>
          </button>
          {cooldownMenuOpen && (
            <div
              className="absolute right-0 mt-1.5 w-56 rounded-2xl border p-1.5 text-[12px]"
              style={{ background: 'var(--surface)', borderColor: 'var(--border)', boxShadow: 'var(--shadow)' }}
            >
              <button
                type="button"
                onClick={() => void applyCooldown(180, true)}
                className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left font-semibold hover:bg-[var(--card-hover)]"
                style={{ color: 'var(--accent)' }}
              >
                <span>Limit 3j &amp; Pindah Siap</span>
                <ArrowRight size={13} />
              </button>
              <div className="my-1 h-px" style={{ background: 'var(--border)' }} />
              {COOLDOWN_PRESETS_MINUTES.map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => void applyCooldown(mins, false)}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left hover:bg-[var(--card-hover)]"
                >
                  <span>Set Cooldown</span>
                  <span className="font-semibold tabular-nums">{mins / 60} jam</span>
                </button>
              ))}
              {profile.cooldownUntilUtc && profile.cooldownUntilUtc > Date.now() && (
                <>
                  <div className="my-1 h-px" style={{ background: 'var(--border)' }} />
                  <button
                    type="button"
                    onClick={() => void applyCooldown(null, false)}
                    className="flex w-full items-center rounded-lg px-2.5 py-1.5 text-left font-semibold hover:bg-[var(--online-soft)]"
                    style={{ color: 'var(--online)' }}
                  >
                    Reset ke Siap Sekarang
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* Zoom */}
      <div
        className="flex h-7 shrink-0 items-center rounded-full border px-0.5"
        style={{ background: 'var(--sidebar)', borderColor: 'var(--border)' }}
      >
        <button type="button" aria-label="Perkecil" onClick={() => changeZoom(-1)} className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-[var(--card-hover)]">
          <Minus size={11} />
        </button>
        <button
          type="button"
          onClick={() => void window.akunMuse.view.setZoom(1)}
          className="min-w-[36px] text-center text-[10.5px] font-semibold tabular-nums"
          style={{ color: 'var(--text-muted)' }}
        >
          {Math.round(zoom * 100)}%
        </button>
        <button type="button" aria-label="Perbesar" onClick={() => changeZoom(1)} className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-[var(--card-hover)]">
          <Plus size={11} />
        </button>
      </div>
    </div>
  )
}
