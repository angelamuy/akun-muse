import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  HardDrive,
  Moon,
  Plus,
  Search,
  WifiOff,
  X
} from 'lucide-react'
import { COUNTDOWN_TICK_MS, MAX_PROFILES } from '../../../shared/constants'
import { t } from '../../../shared/i18n'
import {
  computeDashboardCounts,
  computeProfileStatus,
  formatCountdown
} from '../../../shared/quota-engine'
import type { DashboardFilter } from '../../../shared/types'
import { useAppStore } from '../store/useAppStore'
import { BrandMark } from './../components/BrandMark'
import { ProfileAvatar } from '../components/ProfileIcon'

function formatLocalDateTime(utcMs: number, tz?: string | null): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: tz || undefined,
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      timeZoneName: 'short'
    }).format(new Date(utcMs))
  } catch {
    return new Date(utcMs).toLocaleString('id-ID')
  }
}

export function DashboardView(): React.JSX.Element {
  const snap = useAppStore((s) => s.snap)
  const filter = useAppStore((s) => s.dashboardFilter)
  const setFilter = useAppStore((s) => s.setDashboardFilter)
  const searchQuery = useAppStore((s) => s.searchQuery)
  const setSearchQuery = useAppStore((s) => s.setSearchQuery)
  const searchFocusTick = useAppStore((s) => s.searchFocusTick)
  const navigate = useAppStore((s) => s.navigate)
  const setModal = useAppStore((s) => s.setModal)

  const lang = snap.settings.language
  const searchInputRef = useRef<HTMLInputElement | null>(null)
  const [nowUtc, setNowUtc] = useState(() => Date.now())

  useEffect(() => {
    const timer = setInterval(() => setNowUtc(Date.now()), COUNTDOWN_TICK_MS)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    if (searchFocusTick > 0) searchInputRef.current?.focus()
  }, [searchFocusTick])

  const statuses = useMemo(
    () =>
      snap.profiles.map((p) => ({
        profile: p,
        status: computeProfileStatus(p, snap.observations, snap.jobs, snap.runtime[p.id], snap.transitions, {
          nowUtc,
          online: snap.metrics.online
        })
      })),
    [snap.profiles, snap.observations, snap.jobs, snap.runtime, snap.transitions, snap.metrics.online, nowUtc]
  )

  const counts = useMemo(() => computeDashboardCounts(statuses.map((x) => x.status)), [statuses])
  const q = searchQuery.trim().toLowerCase()

  const filtered = useMemo(() => {
    return statuses.filter(({ profile, status }) => {
      if (q && !profile.alias.toLowerCase().includes(q)) return false
      switch (filter) {
        case 'ready':
          return status.isReady
        case 'video_limit':
          return status.isVideoLimit
        case 'limit':
          return status.isLimit
        case 'login_required':
          return status.isLoginRequired
        case 'working':
          return status.isWorking
        case 'needs_review':
          return status.needsReview
        default:
          return true
      }
    })
  }, [statuses, q, filter])

  const atLimit = snap.profiles.length >= MAX_PROFILES
  const hasRecoveryAlert =
    snap.recovery.uncertainJobsCount > 0 || snap.recovery.interruptedDownloadsCount > 0

  // First-run empty state (PRD 5.1)
  if (snap.profiles.length === 0) {
    return (
      <div className="flex h-full items-center justify-center overflow-y-auto p-6">
        <div className="flex max-w-lg flex-col items-center rounded-3xl border px-8 py-9 text-center" style={{ background: 'var(--surface)', borderColor: 'var(--border)', boxShadow: 'var(--shadow-sm)' }}>
          <BrandMark size={64} className="mb-4" />
          <span
            className="mb-3 rounded-full px-3 py-1 text-[11px] font-semibold"
            style={{ background: 'var(--warn-soft)', color: 'var(--warn)' }}
          >
            {t(lang, 'previewBadge')} · v{snap.appVersion}
          </span>
          <h1 className="text-[22px] font-bold tracking-tight" style={{ color: 'var(--text)' }}>
            {t(lang, 'emptyTitle')}
          </h1>
          <p className="mt-2 text-[13.5px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            {t(lang, 'emptySubtitle')}
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => setModal({ type: 'profile', mode: 'create' })}
              className="btn-primary flex h-10 items-center gap-2 rounded-full px-5 text-[13px] font-semibold"
            >
              <Plus size={16} strokeWidth={2.4} />
              {t(lang, 'addAccount')}
            </button>
          </div>
        </div>
      </div>
    )
  }

  const counterCards: Array<{
    id: DashboardFilter
    label: string
    value: number
    tone: string
    soft: string
  }> = [
    { id: 'all', label: t(lang, 'totalAccounts'), value: counts.total, tone: 'var(--text)', soft: 'var(--surface-subtle)' },
    { id: 'ready', label: t(lang, 'ready'), value: counts.ready, tone: 'var(--online)', soft: 'var(--online-soft)' },
    { id: 'video_limit', label: t(lang, 'videoLimit'), value: counts.videoLimit, tone: 'var(--warn)', soft: 'var(--warn-soft)' },
    { id: 'limit', label: t(lang, 'limit'), value: counts.limit, tone: 'var(--danger)', soft: 'var(--danger-soft)' },
    { id: 'login_required', label: t(lang, 'loginRequired'), value: counts.loginRequired, tone: 'var(--danger)', soft: 'var(--danger-soft)' },
    { id: 'working', label: t(lang, 'working'), value: counts.working, tone: 'var(--accent)', soft: 'var(--accent-soft)' }
  ]

  return (
    <div className="flex h-full flex-col overflow-y-auto px-5 py-4">
      {/* Header */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-[19px] font-bold tracking-tight" style={{ color: 'var(--text)' }}>
            {t(lang, 'navDashboard')}
          </h1>
          <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
            Satu grup utama ({snap.profiles.length}/{MAX_PROFILES} profil). READY tidak menjamin kuota video tersedia.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={atLimit}
            onClick={() => setModal({ type: 'profile', mode: 'create' })}
            className="btn-primary flex h-8.5 items-center gap-1.5 rounded-full px-4 text-[12.5px] font-semibold"
          >
            <Plus size={15} strokeWidth={2.4} />
            {t(lang, 'addAccount')}
          </button>
        </div>
      </div>

      {/* Banners (offline, disk rendah, pemulihan) */}
      <div className="flex flex-col gap-2">
        {!snap.metrics.online && (
          <div
            role="status"
            className="flex items-center gap-2.5 rounded-xl border px-3.5 py-2 text-[12px]"
            style={{ background: 'var(--warn-soft)', borderColor: 'var(--warn)', color: 'var(--warn)' }}
          >
            <WifiOff size={15} className="shrink-0" />
            <span className="font-medium">
              {t(lang, 'offline')} — status READY saat ini dicabut dan data yang ditampilkan adalah pengamatan terakhir.
            </span>
          </div>
        )}

        {snap.metrics.diskWarningActive && snap.metrics.diskFreeBytes !== null && (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-[12px]"
            style={{ background: 'var(--danger-soft)', borderColor: 'var(--danger)', color: 'var(--danger)' }}
          >
            <div className="flex items-center gap-2">
              <HardDrive size={15} className="shrink-0" />
              <span className="font-medium">
                Ruang kosong volume data {(snap.metrics.diskFreeBytes / 1_000_000_000).toFixed(1)} GB (&lt; 15 GB). Penyalinan otomatis ditunda.
              </span>
            </div>
            <button
              type="button"
              onClick={() => void navigate('settings')}
              className="shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold"
              style={{ borderColor: 'var(--danger)' }}
            >
              Kelola penyimpanan
            </button>
          </div>
        )}

        {hasRecoveryAlert && (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-[12px]"
            style={{ background: 'var(--accent-soft)', borderColor: 'var(--card-active-border)', color: 'var(--accent)' }}
          >
            <div className="flex items-center gap-2">
              <AlertTriangle size={15} className="shrink-0" />
              <span className="font-medium">
                Pemulihan: {snap.recovery.uncertainJobsCount} pekerjaan belum pasti, {snap.recovery.interruptedDownloadsCount} unduhan terputus. Tidak ada pengiriman ulang otomatis.
              </span>
            </div>
            <button
              type="button"
              onClick={() => void navigate('activity', { tab: 'jobs' })}
              className="shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold text-white"
              style={{ background: 'var(--accent)' }}
            >
              Tinjau pemulihan
            </button>
          </div>
        )}
      </div>

      {/* 6 Clickable Dashboard Counters (PRD DS-01 & DS-03) */}
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6" role="group" aria-label="Ringkasan status akun">
        {counterCards.map((card) => {
          const active = filter === card.id
          return (
            <button
              key={card.id}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(card.id)}
              className="flex flex-col items-start rounded-2xl border px-3 py-2.5 text-left"
              style={{
                background: active ? card.soft : 'var(--surface)',
                borderColor: active ? card.tone : 'var(--border)'
              }}
            >
              <span className="text-[10.5px] font-bold tracking-wide" style={{ color: active ? card.tone : 'var(--text-muted)' }}>
                {card.label}
              </span>
              <span className="mt-1 text-[22px] font-bold tabular-nums leading-none" style={{ color: card.tone }}>
                {card.value}
              </span>
            </button>
          )
        })}
      </div>

      {/* Search + Filter Perlu Diperiksa + Clear */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <div
          className="flex h-9 min-w-[220px] flex-1 items-center gap-2 rounded-full border px-3"
          style={{ background: 'var(--input-bg)', borderColor: 'var(--border)' }}
        >
          <Search size={14} style={{ color: 'var(--text-muted)' }} />
          <input
            ref={searchInputRef}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`${t(lang, 'searchPlaceholder')} (Ctrl+K)`}
            className="h-full w-full bg-transparent text-[12.5px] outline-none"
            style={{ color: 'var(--text)' }}
          />
          {searchQuery && (
            <button type="button" aria-label="Hapus pencarian" onClick={() => setSearchQuery('')}>
              <X size={13} style={{ color: 'var(--text-muted)' }} />
            </button>
          )}
        </div>

        <button
          type="button"
          aria-pressed={filter === 'needs_review'}
          onClick={() => setFilter(filter === 'needs_review' ? 'all' : 'needs_review')}
          className="flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-[12px] font-semibold"
          style={
            filter === 'needs_review'
              ? { background: 'var(--warn-soft)', borderColor: 'var(--warn)', color: 'var(--warn)' }
              : { background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text-muted)' }
          }
        >
          <AlertTriangle size={13} />
          <span>{t(lang, 'needsReview')}</span>
          <span className="tabular-nums">({counts.needsReview})</span>
        </button>

        {(filter !== 'all' || searchQuery) && (
          <button
            type="button"
            onClick={() => {
              setFilter('all')
              setSearchQuery('')
            }}
            className="flex h-9 items-center gap-1 rounded-full px-3 text-[12px] font-semibold"
            style={{ background: 'var(--surface-subtle)', color: 'var(--text)' }}
          >
            <X size={13} /> {t(lang, 'clearFilter')}
          </button>
        )}
      </div>

      {/* Daftar Kartu Profil */}
      {filtered.length === 0 ? (
        <div
          className="mt-4 rounded-2xl border border-dashed px-6 py-10 text-center text-[13px]"
          style={{ borderColor: 'var(--border-strong)', color: 'var(--text-muted)' }}
        >
          Tidak ada profil yang cocok dengan pencarian atau filter saat ini.
        </div>
      ) : (
        <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map(({ profile, status }) => {
            const gen = status.generalQuota
            const pctText = gen.remainingPct !== null ? `${gen.remainingPct}%` : t(lang, 'unknown')
            const reset = gen.reset
            const resetLabel =
              reset.kind === 'official' && reset.targetUtc
                ? `${formatLocalDateTime(reset.targetUtc, reset.timeZone)} · ${formatCountdown(reset.countdownMs)}`
                : reset.kind === 'official_passed_awaiting'
                  ? 'Jadwal reset terlewati · menunggu verifikasi'
                  : reset.kind === 'estimate' && reset.targetUtc
                    ? `Perkiraan ${formatLocalDateTime(reset.targetUtc, reset.timeZone)}`
                    : reset.kind === 'estimate_passed'
                      ? 'PERKIRAAN RESET TERLEWATI'
                      : 'Waktu reset belum diketahui'

            return (
              <article
                key={profile.id}
                className="flex flex-col rounded-2xl border p-3.5"
                style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
              >
                {/* Header kartu */}
                <div className="flex items-start gap-2.5">
                  <ProfileAvatar alias={profile.alias} color={profile.avatarColor} icon={profile.icon} size={36} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <h2 className="truncate text-[14px] font-semibold" style={{ color: 'var(--text)' }} title={profile.alias}>
                        {profile.alias}
                      </h2>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {status.isReady && (
                        <span className="rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ background: 'var(--online-soft)', color: 'var(--online)' }}>
                          READY
                        </span>
                      )}
                      {status.isVideoLimit && (
                        <span className="rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ background: 'var(--warn-soft)', color: 'var(--warn)' }}>
                          VIDEO LIMIT
                        </span>
                      )}
                      {status.isLimit && (
                        <span className="rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}>
                          LIMIT
                        </span>
                      )}
                      {status.isLoginRequired && (
                        <span className="rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}>
                          LOGIN REQUIRED
                        </span>
                      )}
                      {status.isWorking && (
                        <span
                          className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold"
                          style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                        >
                          {status.isSleeping && <Moon size={10} aria-label="Pekerjaan berlangsung, halaman dihibernasi" />}
                          WORKING
                        </span>
                      )}
                      {status.isChecking && (
                        <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold" style={{ background: 'var(--surface-subtle)', color: 'var(--text-muted)' }}>
                          CHECKING
                        </span>
                      )}
                      {status.isSleeping && !status.isWorking && (
                        <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold" style={{ background: 'var(--sleep-soft)', color: 'var(--sleep)' }}>
                          SLEEPING
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Kuota Umum & Reset */}
                <div className="mt-3 rounded-xl border px-3 py-2 text-[11.5px]" style={{ background: 'var(--sidebar)', borderColor: 'var(--border)' }}>
                  <div className="flex items-center justify-between gap-2">
                    <span style={{ color: 'var(--text-muted)' }}>Kuota umum tersisa</span>
                    <span className="font-bold tabular-nums" style={{ color: gen.remainingPct !== null ? 'var(--text)' : 'var(--text-muted)' }}>
                      {pctText}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-1.5" style={{ color: 'var(--text-muted)' }}>
                    <Clock size={11} className="shrink-0" />
                    <span className="truncate" title={resetLabel}>
                      {resetLabel}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2 text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                    <span>
                      {gen.observedAtUtc
                        ? `${gen.isStale ? 'Data terakhir · ' : ''}${formatLocalDateTime(gen.observedAtUtc, null)}`
                        : 'Belum pernah diperiksa'}
                    </span>
                    {gen.conflict && (
                      <span className="font-semibold" style={{ color: 'var(--danger)' }}>
                        Konflik
                      </span>
                    )}
                  </div>
                </div>

                {/* Aksi kartu */}
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  {status.needsAction ? (
                    <button
                      type="button"
                      onClick={() => void navigate('muse', { profileId: profile.id })}
                      className="btn-primary flex h-8 flex-1 items-center justify-center gap-1 rounded-full px-3 text-[12px] font-semibold"
                    >
                      {t(lang, 'review')}
                    </button>
                  ) : status.isLoginRequired ? (
                    <button
                      type="button"
                      onClick={() => void navigate('muse', { profileId: profile.id })}
                      className="flex h-8 flex-1 items-center justify-center gap-1 rounded-full px-3 text-[12px] font-semibold text-white"
                      style={{ background: 'var(--danger)' }}
                    >
                      {t(lang, 'loginAgain')}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void navigate('muse', { profileId: profile.id })}
                      className="btn-primary flex h-8 flex-1 items-center justify-center gap-1 rounded-full px-3 text-[12px] font-semibold"
                    >
                      {t(lang, 'openMuse')} <ArrowRight size={13} />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => void navigate('profile-detail', { profileId: profile.id })}
                    className="flex h-8 items-center justify-center rounded-full border px-3 text-[11.5px] font-semibold hover:bg-[var(--card-hover)]"
                    style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
                    title="Lihat detail kuota & waktu reset video"
                  >
                    {t(lang, 'videoReset')}
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
