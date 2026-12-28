import { Moon, MoreVertical, Pin } from 'lucide-react'
import type { Profile } from '../../../shared/types'
import { useAppStore } from '../store/useAppStore'
import { formatRelativeTime, useNow } from '../hooks/useRelativeTime'

interface Props {
  profile: Profile
  compact: boolean
  shortcutIndex?: number
}

export function ProfileCard({ profile, compact, shortcutIndex }: Props): React.JSX.Element {
  const activeProfileId = useAppStore((s) => s.activeProfileId)
  const runtime = useAppStore((s) => s.runtime[profile.id])
  const activateProfile = useAppStore((s) => s.activateProfile)
  const showProfileContextMenu = useAppStore((s) => s.showProfileContextMenu)
  const now = useNow()

  const isActive = activeProfileId === profile.id
  const state = runtime?.state ?? 'sleeping'
  const isSleeping = state === 'sleeping'
  const isCrashed = state === 'crashed'
  const isLoading = state === 'loading'
  const isAwakeActive = isActive && !isSleeping && !isCrashed
  const isBackgroundLive = !isActive && !isSleeping && !isCrashed

  const relTime = formatRelativeTime(runtime?.lastOpenedAt ?? profile.lastOpenedAt, now)
  const statusText = isAwakeActive
    ? isLoading
      ? 'Memuat halaman…'
      : 'Sedang aktif'
    : isCrashed
      ? 'Halaman terhenti'
      : isSleeping
        ? `Tidur · ${relTime}`
        : `Di latar · ${relTime}`

  const openMenu = (e: React.MouseEvent): void => {
    e.preventDefault()
    e.stopPropagation()
    void showProfileContextMenu(profile.id)
  }

  if (compact) {
    return (
      <button
        type="button"
        title={`${profile.name} — ${statusText}${shortcutIndex ? ` (Ctrl+${shortcutIndex})` : ''}`}
        onClick={() => void activateProfile(profile.id)}
        onContextMenu={openMenu}
        className={`relative mx-auto flex h-11 w-11 items-center justify-center rounded-2xl border ${
          isActive ? 'profile-card-active' : 'profile-card'
        }`}
      >
        <Avatar profile={profile} size={32} active={isActive} />
        <StatusBadge
          size="sm"
          active={isActive}
          isAwakeActive={isAwakeActive}
          isLoading={isLoading}
          isBackgroundLive={isBackgroundLive}
          isCrashed={isCrashed}
          isSleeping={isSleeping}
        />
      </button>
    )
  }

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => void activateProfile(profile.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          void activateProfile(profile.id)
        }
      }}
      onContextMenu={openMenu}
      className={`group relative flex cursor-pointer items-center gap-2.5 rounded-2xl border px-2.5 py-2 ${
        isActive ? 'profile-card-active' : 'profile-card'
      }`}
    >
      <div className="relative shrink-0">
        <Avatar profile={profile} size={34} active={isActive} />
        <StatusBadge
          size="md"
          active={isActive}
          isAwakeActive={isAwakeActive}
          isLoading={isLoading}
          isBackgroundLive={isBackgroundLive}
          isCrashed={isCrashed}
          isSleeping={isSleeping}
        />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span
            className="truncate text-[13px] font-semibold leading-tight"
            style={{ color: isActive ? 'var(--accent)' : 'var(--text)' }}
          >
            {profile.name}
          </span>
          {profile.isPinned && (
            <Pin
              size={11}
              className="shrink-0"
              style={{ color: 'var(--accent)', fill: 'color-mix(in srgb, var(--accent) 25%, transparent)' }}
              aria-label="Disematkan"
            />
          )}
        </div>
        <div
          className="mt-0.5 truncate text-[11px] leading-tight"
          style={{
            color: isAwakeActive
              ? 'var(--online)'
              : isCrashed
                ? 'var(--danger)'
                : 'var(--text-muted)'
          }}
        >
          {statusText}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        {shortcutIndex && (
          <span
            className="hidden rounded-md px-1 py-0.5 font-mono text-[9.5px] font-medium opacity-0 transition-opacity group-hover:inline-flex group-hover:opacity-100"
            style={{ background: 'var(--surface-subtle)', color: 'var(--text-muted)' }}
          >
            ^{shortcutIndex}
          </span>
        )}
        {isSleeping && (
          <span
            className="flex h-5 items-center rounded-full px-1.5 text-[9.5px] font-bold tracking-tight transition-opacity group-hover:hidden"
            style={{
              background: isActive ? 'var(--surface)' : 'var(--surface-subtle)',
              color: 'var(--sleep)'
            }}
            title="Tidur (RAM dibebaskan)"
          >
            Zz
          </span>
        )}
        <button
          type="button"
          title="Menu akun"
          onClick={openMenu}
          className="flex h-6 w-6 items-center justify-center rounded-full opacity-0 transition-all hover:bg-[var(--surface-subtle)] group-hover:opacity-100"
          style={{ color: 'var(--text-muted)' }}
        >
          <MoreVertical size={14} />
        </button>
      </div>
    </div>
  )
}

function Avatar({ profile, size, active }: { profile: Profile; size: number; active: boolean }): React.JSX.Element {
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-full font-semibold text-white transition-shadow"
      style={{
        width: size,
        height: size,
        background: profile.avatarColor,
        fontSize: size <= 32 ? 11.5 : 12.5,
        boxShadow: active
          ? '0 0 0 2px var(--card-active), 0 0 0 3.5px var(--accent)'
          : 'inset 0 1px 0 rgb(255 255 255 / 0.22)'
      }}
    >
      {profile.avatarText.slice(0, 2)}
    </span>
  )
}

function StatusBadge({
  size,
  active,
  isAwakeActive,
  isLoading,
  isBackgroundLive,
  isCrashed,
  isSleeping
}: {
  size: 'sm' | 'md'
  active: boolean
  isAwakeActive: boolean
  isLoading: boolean
  isBackgroundLive: boolean
  isCrashed: boolean
  isSleeping: boolean
}): React.JSX.Element | null {
  const pos = size === 'sm' ? 'bottom-0.5 right-0.5' : '-bottom-0.5 -right-0.5'
  const ringColor = active ? 'var(--card-active)' : 'var(--sidebar)'
  if (isAwakeActive) {
    return (
      <span
        className={`absolute ${pos} h-2.5 w-2.5 rounded-full ${isLoading ? 'animate-pulse-dot' : ''}`}
        style={{ background: 'var(--online)', border: `2px solid ${ringColor}` }}
      />
    )
  }
  if (isCrashed) {
    return (
      <span
        className={`absolute ${pos} h-2.5 w-2.5 rounded-full`}
        style={{ background: 'var(--danger)', border: `2px solid ${ringColor}` }}
      />
    )
  }
  if (isBackgroundLive) {
    return (
      <span
        className={`absolute ${pos} h-2.5 w-2.5 rounded-full`}
        style={{ background: 'var(--online)', opacity: 0.78, border: `2px solid ${ringColor}` }}
      />
    )
  }
  if (isSleeping) {
    return (
      <span
        className={`absolute ${pos} flex h-3.5 w-3.5 items-center justify-center rounded-full`}
        style={{ background: 'var(--surface)', color: 'var(--sleep)', border: '1px solid var(--border)' }}
      >
        <Moon size={8} strokeWidth={2.4} />
      </span>
    )
  }
  return null
}
