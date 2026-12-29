import {
  Film,
  FolderArchive,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Sparkles,
  Sun,
  Zap
} from 'lucide-react'
import { formatRemainingMs, MAX_PROFILES, SIDEBAR_COMPACT_WIDTH, SIDEBAR_WIDTH } from '../../../shared/constants'
import { computeAccountAvailability } from '../../../shared/workflow-compiler'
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
    { id: 'create' as const, label: t(lang, 'navCreate'), icon: Sparkles },
    { id: 'muse' as const, label: t(lang, 'navMuse'), icon: Film },
    {
      id: 'manage' as const,
      label: t(lang, 'navManage'),
      icon: FolderArchive,
      count: snap.packages.length || undefined
    }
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
      <div className={`flex h-12 shrink-0 items-center ${compact ? 'justify-center px-2' : 'justify-between px-3'}`}>
        {!compact && (
          <div className="flex min-w-0 items-center gap-2">
            <BrandMark size={24} />
            <span className="truncate text-[13.5px] font-semibold tracking-[-0.01em]">{t(lang, 'appName')}</span>
          </div>
        )}
        <button
          type="button"
          onClick={() => void updateSettings({ sidebarCompact: !compact })}
          aria-label={compact ? 'Bentangkan sidebar' : 'Lipat sidebar'}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg hover:bg-[var(--card-hover)]"
          style={{ color: 'var(--text-muted)' }}
        >
          {compact ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
        </button>
      </div>

      <nav className={`mt-1 flex flex-col gap-0.5 ${compact ? 'px-2' : 'px-2.5'}`}>
        {navItems.map(({ id, label, icon: Icon, count }) => {
          const active = screen === id
          return (
            <button
              key={id}
              type="button"
              title={label}
              onClick={() => void navigate(id)}
              className={`flex h-8.5 items-center rounded-lg text-[12.5px] ${
                compact ? 'justify-center px-0' : 'gap-2.5 px-2.5'
              } ${active ? 'font-semibold' : 'font-medium hover:bg-[var(--card-hover)]'}`}
              style={
                active
                  ? { background: 'var(--card-active)', color: 'var(--text)' }
                  : { color: 'var(--text-muted)' }
              }
            >
              <Icon size={15} strokeWidth={active ? 2.1 : 1.75} className="shrink-0" />
              {!compact && (
                <>
                  <span className="min-w-0 flex-1 truncate text-left">{label}</span>
                  {count !== undefined && (
                    <span
                      className="rounded-md px-1.5 py-0.5 text-[10.5px] font-medium tabular-nums"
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

      <div className="mt-4 flex min-h-0 flex-1 flex-col border-t pt-3" style={{ borderColor: 'var(--border)' }}>
        <div className={`mb-1.5 flex items-center ${compact ? 'justify-center px-2' : 'justify-between px-3'}`}>
          {!compact && (
            <div className="flex items-center gap-1.5 text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
              <span>Akun</span>
              <span className="tabular-nums opacity-75">
                {snap.profiles.length}/{MAX_PROFILES}
              </span>
            </div>
          )}
          <button
            type="button"
            disabled={atLimit}
            title={atLimit ? t(lang, 'maxProfilesReached') : `${t(lang, 'addAccount')} (Ctrl+N)`}
            aria-label={t(lang, 'addAccount')}
            onClick={() => setModal({ type: 'profile', mode: 'create' })}
            className="flex h-6 w-6 items-center justify-center rounded-lg hover:bg-[var(--card-hover)] disabled:opacity-35"
            style={{ color: 'var(--text-muted)' }}
          >
            <Plus size={14} strokeWidth={2.2} />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-2">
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
                title={`${p.alias} - ${stateLabel}`}
                onClick={() => void navigate('muse', { profileId: p.id })}
                onContextMenu={(e) => {
                  e.preventDefault()
                  void window.akunMuse.profiles.showContextMenu(p.id)
                }}
                className={`flex w-full items-center rounded-lg text-left ${
                  compact ? 'h-9.5 justify-center px-0' : 'gap-2.5 px-2 py-1.5'
                } ${active ? '' : 'hover:bg-[var(--card-hover)]'}`}
                style={{
                  background: active ? 'var(--card-active)' : 'transparent'
                }}
              >
                <div className="relative shrink-0">
                  <ProfileAvatar alias={p.alias} color={p.avatarColor} icon={p.icon} size={26} />
                  <span
                    className={`absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border-2 ${
                      avail.state === 'rendering' ? 'animate-pulse-dot' : ''
                    }`}
                    style={{ background: dotColor, borderColor: 'var(--sidebar)' }}
                  />
                </div>
                {!compact && (
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[12px] font-medium leading-tight" style={{ color: 'var(--text)' }}>
                      {p.alias}
                    </div>
                    <div className="truncate text-[10.5px] leading-tight" style={{ color: avail.state === 'ready' ? 'var(--text-muted)' : dotColor }}>
                      {stateLabel}
                    </div>
                  </div>
                )}
              </button>
            )
          })}
        </div>
      </div>

      <div className={`shrink-0 border-t py-2.5 ${compact ? 'flex flex-col items-center gap-1.5 px-1' : 'px-2.5'}`} style={{ borderColor: 'var(--border)' }}>
        {!compact && (
          <div className="mb-2 flex items-center justify-between px-1 text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
            <span>{snap.metrics.appRamMB} MB RAM</span>
            {snap.metrics.pressure !== 'normal' && (
              <span
                className="rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
                style={{
                  background: snap.metrics.pressure === 'critical' ? 'var(--danger-soft)' : 'var(--warn-soft)',
                  color: snap.metrics.pressure === 'critical' ? 'var(--danger)' : 'var(--warn)'
                }}
              >
                {snap.metrics.pressure === 'pressured' ? 'Padat' : 'Kritis'}
              </span>
            )}
          </div>
        )}
        <div className={`flex items-center ${compact ? 'flex-col gap-1' : 'gap-1.5'}`}>
          <button
            type="button"
            title={isDark ? 'Ganti ke Tema Terang' : 'Ganti ke Tema Gelap'}
            aria-label={isDark ? 'Ganti ke Tema Terang' : 'Ganti ke Tema Gelap'}
            onClick={() => void updateSettings({ theme: isDark ? 'light' : 'dark' })}
            className="flex h-7.5 w-7.5 items-center justify-center rounded-lg border hover:bg-[var(--card-hover)]"
            style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
          >
            {isDark ? <Sun size={13} /> : <Moon size={13} />}
          </button>
          <button
            type="button"
            title="Tidurkan semua halaman Muse yang idle"
            onClick={() => void hibernateIdle()}
            className={`flex h-7.5 items-center justify-center gap-1.5 rounded-lg border text-[11.5px] font-medium hover:bg-[var(--card-hover)] ${
              compact ? 'w-7.5' : 'flex-1 px-2'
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
