import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clapperboard,
  Gauge,
  Home,
  LayoutDashboard,
  Lock,
  Minus,
  Moon,
  Plus,
  RotateCw,
  Shield
} from 'lucide-react'
import { clampZoom, TOP_STRIP_HEIGHT, ZOOM_STEPS } from '../../../shared/constants'
import { t } from '../../../shared/i18n'
import { useAppStore } from '../store/useAppStore'
import { ProfileAvatar } from './ProfileIcon'

/** Bilah kontrol atas untuk layar Halaman Muse (PRD 5.3 & VD-02). */
export function TopControlStrip(): React.JSX.Element {
  const snap = useAppStore((s) => s.snap)
  const selectedProfileId = useAppStore((s) => s.selectedProfileId)
  const navigate = useAppStore((s) => s.navigate)
  const setModal = useAppStore((s) => s.setModal)
  const showToast = useAppStore((s) => s.showToast)

  const lang = snap.settings.language
  const profile = snap.profiles.find((p) => p.id === selectedProfileId) ?? null
  const rt = selectedProfileId ? snap.runtime[selectedProfileId] : undefined
  const zoom = profile?.zoomFactor ?? 1
  const url = rt?.currentUrl || profile?.lastUrl || snap.settings.baseUrl
  const activeJob = snap.jobs.find((j) => ['sending', 'processing', 'needs_action', 'uncertain'].includes(j.status))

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

  const toggleKeepAwake = async (): Promise<void> => {
    if (!profile) return
    const next = !(rt?.keepAwake ?? false)
    await window.akunMuse.view.setKeepAwake(profile.id, next)
    showToast(next ? 'Keep Awake diaktifkan untuk halaman ini' : 'Keep Awake dimatikan', 'info')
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
      className="flex shrink-0 items-center gap-1.5 border-b px-2.5"
      style={{ background: 'var(--surface)', borderColor: 'var(--border)', height: TOP_STRIP_HEIGHT }}
    >
      <button
        type="button"
        onClick={() => void navigate('dashboard')}
        className="flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[12px] font-medium hover:bg-[var(--card-hover)]"
        style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
      >
        <LayoutDashboard size={13} />
        <span>{t(lang, 'backToDashboard')}</span>
      </button>

      <div className="mx-0.5 h-4 w-px" style={{ background: 'var(--border)' }} />

      <button type="button" aria-label="Kembali" title="Kembali" disabled={!rt?.canGoBack} onClick={() => doNav('back')} className={btn}>
        <ArrowLeft size={14} />
      </button>
      <button type="button" aria-label="Maju" title="Maju" disabled={!rt?.canGoForward} onClick={() => doNav('forward')} className={btn}>
        <ArrowRight size={14} />
      </button>
      <button type="button" aria-label={t(lang, 'reload')} title={t(lang, 'reload')} onClick={() => doNav('reload')} className={btn}>
        <RotateCw size={14} className={rt?.pageState === 'loading' ? 'animate-pulse-dot' : ''} />
      </button>
      <button type="button" aria-label={t(lang, 'home')} title={t(lang, 'home')} onClick={() => doNav('home')} className={btn}>
        <Home size={14} />
      </button>

      {/* Identitas profil aktif + URL resmi */}
      <div
        className="mx-1 flex h-8 min-w-0 flex-1 items-center gap-2 rounded-full border px-2.5"
        style={{ background: 'var(--sidebar)', borderColor: 'var(--border)' }}
      >
        {profile && (
          <>
            <ProfileAvatar alias={profile.alias} color={profile.avatarColor} icon={profile.icon} size={18} />
            <span className="max-w-[140px] shrink-0 truncate text-[12px] font-semibold" style={{ color: 'var(--text)' }}>
              {profile.alias}
            </span>
            <span className="h-3.5 w-px shrink-0" style={{ background: 'var(--border-strong)' }} />
          </>
        )}
        <Lock size={12} className="shrink-0" style={{ color: 'var(--online)' }} />
        <span className="truncate text-[11.5px] tabular-nums" style={{ color: 'var(--text-muted)' }} title={url}>
          {url}
        </span>
        {rt && rt.protection.reasons.length > 0 && (
          <span
            className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold"
            style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
            title={rt.protection.reasons.join(', ')}
          >
            <Shield size={10} /> Dilindungi
          </span>
        )}
      </div>

      {/* Tandai Login cepat saat status belum terautentikasi */}
      {profile && profile.authState !== 'authenticated' && (
        <button
          type="button"
          onClick={() => void markAuthenticated()}
          className="flex h-7 shrink-0 items-center gap-1 rounded-full border px-2.5 text-[11.5px] font-semibold hover:bg-[var(--online-soft)]"
          style={{ borderColor: 'var(--online)', background: 'var(--online-soft)', color: 'var(--online)' }}
          title="Tandai akun ini sudah berhasil login di Muse"
        >
          <CheckCircle2 size={13} />
          <span className="hidden lg:inline">Tandai Login</span>
        </button>
      )}

      {/* Catat Kuota cepat */}
      {profile && (
        <button
          type="button"
          onClick={() => setModal({ type: 'record-observation', profileId: profile.id, quotaType: 'general' })}
          className="flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[11.5px] font-semibold hover:bg-[var(--card-hover)]"
          style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
          title="Catat pengamatan kuota umum atau video"
        >
          <Gauge size={13} />
          <span className="hidden xl:inline">Catat Kuota</span>
        </button>
      )}

      {/* Catat Giliran Video (VD-02) */}
      {profile && (
        <button
          type="button"
          onClick={() =>
            activeJob
              ? void navigate('activity', { tab: 'jobs' })
              : setModal({ type: 'start-job', profileId: profile.id })
          }
          className="flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[11.5px] font-semibold hover:bg-[var(--card-hover)]"
          style={
            activeJob
              ? { borderColor: 'var(--accent)', background: 'var(--accent-soft)', color: 'var(--accent)' }
              : { borderColor: 'var(--border)', color: 'var(--text)' }
          }
          title={activeJob ? 'Satu giliran video sedang aktif — klik untuk meninjau' : t(lang, 'startVideoTurn')}
        >
          <Clapperboard size={13} />
          <span className="hidden xl:inline">{activeJob ? 'Giliran Aktif' : 'Catat Video'}</span>
        </button>
      )}

      {/* Keep Awake */}
      {profile && (
        <button
          type="button"
          aria-pressed={Boolean(rt?.keepAwake)}
          title="Keep Awake: tahan halaman ini tetap hidup sampai dimatikan (tidak mencegah Windows tidur)"
          onClick={() => void toggleKeepAwake()}
          className="flex h-7 shrink-0 items-center gap-1 rounded-full border px-2.5 text-[11px] font-semibold"
          style={
            rt?.keepAwake
              ? { background: 'var(--warn-soft)', borderColor: 'var(--warn)', color: 'var(--warn)' }
              : { background: 'var(--sidebar)', borderColor: 'var(--border)', color: 'var(--text-muted)' }
          }
        >
          <Moon size={12} />
          <span className="hidden lg:inline">Keep Awake</span>
        </button>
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
          className="min-w-[38px] text-center text-[11px] font-semibold tabular-nums"
          style={{ color: 'var(--text-muted)' }}
          title="Reset ke 100%"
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
