import {
  Activity,
  BarChart3,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings
} from 'lucide-react'
import { MAX_PROFILES } from '../../../shared/constants'
import { t } from '../../../shared/i18n'
import { computeDashboardCounts, computeProfileStatus } from '../../../shared/quota-engine'
import { useAppStore } from '../store/useAppStore'
import { BrandMark } from './BrandMark'
import { ProfileAvatar } from './ProfileIcon'

export function Sidebar(): React.JSX.Element {
  const snap = useAppStore((s) => s.snap)
  const screen = useAppStore((s) => s.screen)
  const selectedProfileId = useAppStore((s) => s.selectedProfileId)
  const navigate = useAppStore((s) => s.navigate)
  const setModal = useAppStore((s) => s.setModal)
  const updateSettings = useAppStore((s) => s.updateSettings)

  const lang = snap.settings.language
  const compact = snap.settings.sidebarCompact
  const nowUtc = Date.now()
  const statuses = snap.profiles.map((p) =>
    computeProfileStatus(p, snap.observations, snap.jobs, snap.runtime[p.id], snap.transitions, {
      nowUtc,
      online: snap.metrics.online
    })
  )
  const counts = computeDashboardCounts(statuses)
  const openActivities = snap.activities.filter((a) => a.isOpen).length
  const atLimit = snap.profiles.length >= MAX_PROFILES

  const navItems = [
    {
      id: 'dashboard' as const,
      label: t(lang, 'navDashboard'),
      icon: LayoutDashboard,
      badge: counts.loginRequired > 0 ? counts.loginRequired : undefined,
      badgeTone: 'danger' as const
    },
    {
      id: 'activity' as const,
      label: t(lang, 'navActivity'),
      icon: Activity,
      badge: openActivities > 0 ? openActivities : undefined,
      badgeTone: 'accent' as const
    },
    {
      id: 'statistics' as const,
      label: t(lang, 'navStats'),
      icon: BarChart3
    },
    {
      id: 'settings' as const,
      label: t(lang, 'navSettings'),
      icon: Settings
    }
  ]

  return (
    <aside
      aria-label="Navigasi utama"
      className="flex h-full shrink-0 flex-col border-r"
      style={{ background: 'var(--sidebar)', borderColor: 'var(--border)', width: compact ? 64 : 236 }}
    >
      {/* Header Brand */}
      <div className={`flex h-12 shrink-0 items-center ${compact ? 'justify-center px-2' : 'justify-between px-3'}`}>
        {!compact && (
          <div className="flex min-w-0 items-center gap-2">
            <BrandMark size={26} />
            <div className="min-w-0">
              <div className="truncate text-[13.5px] font-semibold leading-tight" style={{ color: 'var(--text)' }}>
                {t(lang, 'appName')}
              </div>
              <div className="text-[9.5px] font-semibold" style={{ color: 'var(--warn)' }}>
                {t(lang, 'previewBadge')}
              </div>
            </div>
          </div>
        )}
        <button
          type="button"
          aria-label={compact ? 'Bentangkan sidebar' : 'Lipat sidebar'}
          title={compact ? 'Bentangkan sidebar' : 'Lipat sidebar'}
          onClick={() => void updateSettings({ sidebarCompact: !compact })}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full hover:bg-[var(--card-hover)]"
          style={{ color: 'var(--text-muted)' }}
        >
          {compact ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
        </button>
      </div>

      {/* Primary CTA: Tambah Akun (AK-01) */}
      <div className={compact ? 'flex justify-center px-2 pb-2' : 'px-3 pb-2'}>
        <button
          type="button"
          disabled={atLimit}
          title={atLimit ? t(lang, 'maxProfilesReached') : `${t(lang, 'addAccount')} (Ctrl+N)`}
          aria-label={t(lang, 'addAccount')}
          onClick={() => setModal({ type: 'profile', mode: 'create' })}
          className={`btn-primary flex items-center justify-center rounded-full font-semibold ${
            compact ? 'h-9 w-9' : 'h-8.5 w-full gap-1.5 px-3 text-[12.5px]'
          }`}
        >
          <Plus size={15} strokeWidth={2.4} />
          {!compact && <span>{t(lang, 'addAccount')}</span>}
        </button>
      </div>

      {/* Menu Utama */}
      <nav className={`flex flex-col gap-0.5 ${compact ? 'px-2' : 'px-2.5'}`} aria-label="Menu layar">
        {navItems.map(({ id, label, icon: Icon, badge, badgeTone }) => {
          const active = screen === id || (id === 'dashboard' && screen === 'profile-detail')
          return (
            <button
              key={id}
              type="button"
              title={label}
              aria-current={active ? 'page' : undefined}
              onClick={() => void navigate(id)}
              className={`flex h-9 items-center rounded-xl text-[12.5px] font-medium ${
                active ? 'nav-item-active font-semibold' : 'nav-item'
              } ${compact ? 'justify-center px-0' : 'gap-2.5 px-2.5'}`}
            >
              <Icon size={16} className="shrink-0" />
              {!compact && <span className="truncate">{label}</span>}
              {!compact && badge !== undefined && (
                <span
                  className="ml-auto rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums leading-none"
                  style={
                    badgeTone === 'danger'
                      ? { background: 'var(--danger-soft)', color: 'var(--danger)' }
                      : { background: 'var(--accent-soft)', color: 'var(--accent)' }
                  }
                >
                  {badge}
                </span>
              )}
            </button>
          )
        })}
      </nav>

      {/* Daftar Profil Cepat (0–20) */}
      <div className="mt-3 flex min-h-0 flex-1 flex-col border-t pt-2" style={{ borderColor: 'var(--border)' }}>
        {!compact && (
          <div className="flex items-center justify-between px-3 pb-1.5 text-[10.5px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
            <span>Profil</span>
            <span className="tabular-nums">
              {snap.profiles.length}/{MAX_PROFILES}
            </span>
          </div>
        )}
        <div className={`flex-1 overflow-y-auto pb-2 ${compact ? 'px-2' : 'px-2'}`}>
          {snap.profiles.map((p) => {
            const st = statuses.find((x) => x.profileId === p.id)!
            const isSelected = (screen === 'muse' || screen === 'profile-detail') && selectedProfileId === p.id
            const dotColor = st.isLoginRequired
              ? 'var(--danger)'
              : st.isWorking
                ? 'var(--accent)'
                : st.isLimit
                  ? 'var(--warn)'
                  : st.isReady
                    ? 'var(--online)'
                    : 'var(--sleep)'
            return (
              <button
                key={p.id}
                type="button"
                title={p.alias}
                onClick={() => void navigate('muse', { profileId: p.id })}
                onContextMenu={(e) => {
                  e.preventDefault()
                  void window.akunMuse.profiles.showContextMenu(p.id)
                }}
                className={`mb-0.5 flex w-full items-center rounded-xl text-left ${
                  isSelected ? 'nav-item-active font-semibold' : 'nav-item'
                } ${compact ? 'justify-center py-1.5' : 'gap-2 px-2 py-1.5'}`}
              >
                <span className="relative shrink-0">
                  <ProfileAvatar alias={p.alias} color={p.avatarColor} icon={p.icon} size={24} />
                  <span
                    className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full"
                    style={{ background: dotColor, border: '1.5px solid var(--sidebar)' }}
                  />
                </span>
                {!compact && <span className="min-w-0 flex-1 truncate text-[12px]">{p.alias}</span>}
              </button>
            )
          })}
        </div>
      </div>

      {/* Footer status beban ringan */}
      <div
        className="shrink-0 border-t px-3 py-2 text-[10.5px] tabular-nums"
        style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
      >
        {compact ? (
          <div className="text-center font-semibold" title={`${snap.metrics.livePageCount} halaman hidup`}>
            {snap.metrics.livePageCount}
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <span className="truncate">
              {snap.metrics.livePageCount} hidup · {snap.metrics.appRamMB} MB
            </span>
            <span
              className="shrink-0 rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold"
              style={
                snap.metrics.pressure === 'critical'
                  ? { background: 'var(--danger-soft)', color: 'var(--danger)' }
                  : snap.metrics.pressure === 'pressured'
                    ? { background: 'var(--warn-soft)', color: 'var(--warn)' }
                    : { background: 'var(--online-soft)', color: 'var(--online)' }
              }
            >
              {snap.metrics.pressure === 'critical'
                ? 'Kritis'
                : snap.metrics.pressure === 'pressured'
                  ? 'Tertekan'
                  : 'Normal'}
            </span>
          </div>
        )}
      </div>
    </aside>
  )
}
