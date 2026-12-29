import {
  Clapperboard,
  Film,
  Images,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Sun,
  Users,
  Zap
} from 'lucide-react'
import { formatRemainingMs, MAX_PROFILES, SIDEBAR_COMPACT_WIDTH, SIDEBAR_WIDTH } from '../../../shared/constants'
import { computeAccountAvailability } from '../../../shared/cinema-compiler'
import { t } from '../../../shared/i18n'
import { useAppStore } from '../store/useAppStore'
import { BrandMark } from './BrandMark'
import { ProfileAvatar } from './ProfileIcon'

export function Sidebar(): React.JSX.Element {
  const snap = useAppStore((s) => s.snap)
  const screen = useAppStore((s) => s.screen)
  const selectedProfileId = useAppStore((s) => s.selectedProfileId)
  const isDark = useAppStore((s) => s.isDark)
  const navigate = useAppStore((s) => s.navigate)
  const setModal = useAppStore((s) => s.setModal)
  const updateSettings = useAppStore((s) => s.updateSettings)
  const showToast = useAppStore((s) => s.showToast)

  const lang = snap.settings.language
  const compact = snap.settings.sidebarCompact
  const atLimit = snap.profiles.length >= MAX_PROFILES
  const nowUtc = Date.now()

  const navItems = [
    { id: 'studio' as const, label: t(lang, 'navStudio'), icon: Clapperboard },
    { id: 'muse' as const, label: t(lang, 'navMuse'), icon: Film },
    { id: 'vault' as const, label: t(lang, 'navVault'), icon: Images, count: snap.media.length || undefined },
    { id: 'accounts' as const, label: t(lang, 'navAccounts'), icon: Users, count: snap.profiles.length || undefined }
  ]

  const hibernateIdle = async (): Promise<void> => {
    const count = await window.akunMuse.view.hibernateAllIdle()
    showToast(
      count > 0 ? `${count} halaman idle ditidurkan.` : 'Tidak ada halaman idle yang bisa ditidurkan.',
      'info'
    )
  }

  return (
    <aside
      aria-label="Navigasi utama"
      className="flex h-full shrink-0 flex-col border-r"
      style={{
        background: 'var(--sidebar)',
        borderColor: 'var(--border)',
        width: compact ? SIDEBAR_COMPACT_WIDTH : SIDEBAR_WIDTH
      }}
    >
      {/* Brand header */}
      <div className={`flex h-12 shrink-0 items-center ${compact ? 'justify-center px-2' : 'justify-between px-3'}`}>
        {!compact && (
          <div className="flex min-w-0 items-center gap-2">
            <BrandMark size={26} />
            <div className="min-w-0">
              <div className="truncate text-[13.5px] font-bold leading-tight">{t(lang, 'appName')}</div>
              <div className="text-[10px] font-semibold tracking-wide" style={{ color: 'var(--accent)' }}>
                {t(lang, 'studioTag')} · v3.0
              </div>
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={() => void updateSettings({ sidebarCompact: !compact })}
          aria-label={compact ? 'Bentangkan sidebar' : 'Lipat sidebar'}
          title={compact ? 'Bentangkan sidebar' : 'Lipat sidebar'}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full hover:bg-[var(--card-hover)]"
          style={{ color: 'var(--text-muted)' }}
        >
          {compact ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
        </button>
      </div>

      {/* Add Account CTA */}
      <div className={compact ? 'flex justify-center px-2 pb-2.5' : 'px-3 pb-2.5'}>
        <button
          type="button"
          disabled={atLimit}
          title={atLimit ? t(lang, 'maxProfilesReached') : `${t(lang, 'addAccount')} (Ctrl+N)`}
          onClick={() => setModal({ type: 'profile', mode: 'create' })}
          className={`btn-primary flex items-center justify-center rounded-full font-semibold ${
            compact ? 'h-9 w-9' : 'h-8.5 w-full gap-1.5 px-3 text-[12.5px]'
          }`}
        >
          <Plus size={15} strokeWidth={2.4} />
          {!compact && <span>{t(lang, 'addAccount')}</span>}
        </button>
      </div>

      {/* Main Nav (4 Focused Screens) */}
      <nav className={`flex flex-col gap-0.5 ${compact ? 'px-2' : 'px-2.5'}`}>
        {navItems.map(({ id, label, icon: Icon, count }) => {
          const active = screen === id
          return (
            <button
              key={id}
              type="button"
              title={label}
              onClick={() => void navigate(id)}
              className={`flex h-9 items-center rounded-xl text-[12.5px] font-medium ${
                compact ? 'justify-center px-0' : 'gap-2.5 px-2.5'
              } ${active ? 'font-semibold' : 'hover:bg-[var(--card-hover)]'}`}
              style={
                active
                  ? { background: 'var(--card-active)', color: 'var(--accent)' }
                  : { color: 'var(--text-muted)' }
              }
            >
              <Icon size={16} strokeWidth={active ? 2.2 : 1.8} className="shrink-0" />
              {!compact && (
                <>
                  <span className="min-w-0 flex-1 truncate text-left">{label}</span>
                  {count !== undefined && (
                    <span
                      className="rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums"
                      style={{ background: 'var(--surface-subtle)', color: 'var(--text-muted)' }}
                    >
                      {count}
                    </span>
                  )}
                </>
              )}
            </button>
          )
        })}
      </nav>

      {/* Account Switcher */}
      <div className="mt-3 flex min-h-0 flex-1 flex-col border-t pt-2.5" style={{ borderColor: 'var(--border)' }}>
        {!compact && (
          <div className="mb-1.5 flex items-center justify-between px-3 text-[10px] font-bold tracking-wider uppercase" style={{ color: 'var(--text-muted)' }}>
            <span>Akun Muse</span>
            <span className="tabular-nums">{snap.profiles.length}/{MAX_PROFILES}</span>
          </div>
        )}
        <div className={`min-h-0 flex-1 space-y-1 overflow-y-auto ${compact ? 'px-2' : 'px-2'}`}>
          {snap.profiles.map((p) => {
            const rt = snap.runtime[p.id]
            const avail = computeAccountAvailability(p, rt, nowUtc)
            const active = screen === 'muse' && selectedProfileId === p.id
            const dotColor =
              avail.state === 'login_required'
                ? 'var(--danger)'
                : avail.state === 'cooldown'
                  ? 'var(--warn)'
                  : avail.state === 'rendering'
                    ? 'var(--accent)'
                    : 'var(--online)'
            const stateLabel =
              avail.state === 'login_required'
                ? t(lang, 'loginRequired')
                : avail.state === 'cooldown'
                  ? formatRemainingMs(avail.cooldownRemainingMs)
                  : avail.state === 'rendering'
                    ? t(lang, 'rendering')
                    : t(lang, 'ready')

            return (
              <button
                key={p.id}
                type="button"
                title={`${p.alias} · ${stateLabel}`}
                onClick={() => void navigate('muse', { profileId: p.id })}
                onContextMenu={(e) => {
                  e.preventDefault()
                  void window.akunMuse.profiles.showContextMenu(p.id)
                }}
                className={`flex w-full items-center rounded-xl border text-left ${
                  compact ? 'h-10 justify-center px-0' : 'gap-2.5 px-2 py-1.5'
                } ${active ? '' : 'hover:bg-[var(--card-hover)]'}`}
                style={{
                  background: active ? 'var(--card-active)' : 'transparent',
                  borderColor: active ? 'var(--card-active-border)' : 'transparent'
                }}
              >
                <div className="relative shrink-0">
                  <ProfileAvatar alias={p.alias} color={p.avatarColor} icon={p.icon} size={28} />
                  <span
                    className={`absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border-2 ${
                      avail.state === 'rendering' ? 'animate-pulse-dot' : ''
                    }`}
                    style={{ background: dotColor, borderColor: 'var(--sidebar)' }}
                  />
                </div>
                {!compact && (
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[12px] font-semibold leading-tight" style={{ color: 'var(--text)' }}>
                      {p.alias}
                    </div>
                    <div className="truncate text-[10px] font-medium leading-tight" style={{ color: dotColor }}>
                      {stateLabel}
                      {avail.isLive ? ' · Aktif' : ''}
                    </div>
                  </div>
                )}
              </button>
            )
          })}
          {!compact && snap.profiles.length === 0 && (
            <div className="rounded-xl border border-dashed px-3 py-4 text-center text-[11px]" style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}>
              Belum ada akun Muse. Klik <strong>Tambah Akun</strong>.
            </div>
          )}
        </div>
      </div>

      {/* Footer Meter & Controls */}
      <div className={`shrink-0 border-t py-2 ${compact ? 'flex flex-col items-center gap-1.5 px-1' : 'px-2.5'}`} style={{ borderColor: 'var(--border)' }}>
        {!compact && (
          <div className="mb-1.5 flex items-center justify-between px-1 text-[10.5px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
            <span>
              {snap.metrics.livePageCount} hidup · {snap.metrics.appRamMB} MB
            </span>
            <span
              className="rounded-full px-1.5 py-0.5 text-[9.5px] font-bold uppercase"
              style={{
                background:
                  snap.metrics.pressure === 'critical'
                    ? 'var(--danger-soft)'
                    : snap.metrics.pressure === 'pressured'
                      ? 'var(--warn-soft)'
                      : 'var(--online-soft)',
                color:
                  snap.metrics.pressure === 'critical'
                    ? 'var(--danger)'
                    : snap.metrics.pressure === 'pressured'
                      ? 'var(--warn)'
                      : 'var(--online)'
              }}
            >
              {snap.metrics.pressure === 'normal' ? 'Lancar' : snap.metrics.pressure === 'pressured' ? 'Padat' : 'Kritis'}
            </span>
          </div>
        )}
        <div className={`flex items-center ${compact ? 'flex-col gap-1' : 'gap-1.5'}`}>
          <button
            type="button"
            title={isDark ? 'Ganti ke Tema Terang' : 'Ganti ke Tema Gelap'}
            aria-label="Ganti tema"
            onClick={() => void updateSettings({ theme: isDark ? 'light' : 'dark' })}
            className="flex h-7 w-7 items-center justify-center rounded-lg border hover:bg-[var(--card-hover)]"
            style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
          >
            {isDark ? <Sun size={13} /> : <Moon size={13} />}
          </button>
          <button
            type="button"
            title="Tidurkan semua halaman Muse yang idle"
            onClick={() => void hibernateIdle()}
            className={`flex h-7 items-center justify-center gap-1 rounded-lg border text-[11px] font-medium hover:bg-[var(--card-hover)] ${
              compact ? 'w-7' : 'flex-1 px-2'
            }`}
            style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
          >
            <Zap size={12} />
            {!compact && <span>{t(lang, 'hibernateIdle')}</span>}
          </button>
        </div>
      </div>
    </aside>
  )
}
