import { MoreVertical, Moon } from 'lucide-react'
import type { Profile } from '../../../shared/types'
import { useAppStore } from '../store/useAppStore'
import { formatRelativeTime, useNow } from '../hooks/useRelativeTime'

interface Props {
  profile: Profile
  compact: boolean
}

export function ProfileCard({ profile, compact }: Props): React.JSX.Element {
  const activeProfileId = useAppStore((s) => s.activeProfileId)
  const runtime = useAppStore((s) => s.runtime[profile.id])
  const activateProfile = useAppStore((s) => s.activateProfile)
  const openContextMenu = useAppStore((s) => s.openContextMenu)
  const now = useNow()

  const isActive = activeProfileId === profile.id
  const state = runtime?.state ?? 'sleeping'
  const isSleeping = state === 'sleeping'
  const isCrashed = state === 'crashed'
  const isLoading = state === 'loading'

  const statusText = isActive
    ? isLoading
      ? 'Memuat…'
      : 'Sedang aktif'
    : isCrashed
      ? 'Halaman terhenti'
      : `Dibuka ${formatRelativeTime(runtime?.lastOpenedAt ?? profile.lastOpenedAt, now)}`

  const openMenu = (e: React.MouseEvent): void => {
    e.preventDefault()
    e.stopPropagation()
    openContextMenu({ x: e.clientX, y: e.clientY, profileId: profile.id })
  }

  if (compact) {
    return (
      <button
        type="button"
        title={`${profile.name} — ${statusText}`}
        onClick={() => void activateProfile(profile.id)}
        onContextMenu={openMenu}
        className="relative mx-auto flex h-10 w-10 items-center justify-center rounded-xl transition-colors hover:bg-[var(--card-hover)]"
        style={isActive ? { background: 'var(--card-active)', boxShadow: 'inset 3px 0 0 var(--accent)' } : undefined}
      >
        <Avatar profile={profile} size={30} />
        {isSleeping && (
          <span
            className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full text-[8px] font-bold"
            style={{ background: 'var(--sidebar)', color: 'var(--sleep)', border: '1px solid var(--border)' }}
          >
            Zz
          </span>
        )}
        {isCrashed && (
          <span
            className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full"
            style={{ background: 'var(--danger)', border: '2px solid var(--sidebar)' }}
          />
        )}
        {isActive && !isCrashed && (
          <span
            className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full"
            style={{ background: 'var(--online)', border: '2px solid var(--sidebar)' }}
          />
        )}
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
      className="group relative flex cursor-pointer items-center gap-2.5 rounded-xl border px-2.5 py-2 transition-colors"
      style={
        isActive
          ? { background: 'var(--card-active)', borderColor: 'color-mix(in srgb, var(--accent) 55%, transparent)' }
          : { background: 'transparent', borderColor: 'transparent' }
      }
      onMouseEnter={(e) => {
        if (!isActive) e.currentTarget.style.background = 'var(--card-hover)'
      }}
      onMouseLeave={(e) => {
        if (!isActive) e.currentTarget.style.background = 'transparent'
      }}
    >
      {isActive && (
        <span
          className="absolute left-0 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-r-full"
          style={{ background: 'var(--accent)' }}
        />
      )}

      <div className="relative shrink-0">
        <Avatar profile={profile} size={32} />
        {isCrashed && (
          <span
            className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full"
            style={{ background: 'var(--danger)', border: '2px solid var(--sidebar)' }}
          />
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-[13px] font-medium leading-tight" style={{ color: 'var(--text)' }}>
            {profile.name}
          </span>
          {profile.isPinned && <span className="text-[10px]" style={{ color: 'var(--accent)' }}>📌</span>}
        </div>
        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] leading-tight" style={{ color: 'var(--text-muted)' }}>
          {isActive ? (
            <>
              <span
                className={`inline-block h-1.5 w-1.5 rounded-full ${isLoading ? 'animate-pulse-dot' : ''}`}
                style={{ background: 'var(--online)' }}
              />
              <span style={{ color: 'var(--online)' }}>{statusText}</span>
            </>
          ) : isCrashed ? (
            <>
              <span className="inline-block h-1.5 w-1.5 rounded-full" style={{ background: 'var(--danger)' }} />
              <span style={{ color: 'var(--danger)' }}>{statusText}</span>
            </>
          ) : (
            <>
              {isSleeping && <Moon size={10} style={{ color: 'var(--sleep)' }} />}
              <span className="truncate">{statusText}</span>
            </>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-0.5">
        {isSleeping && (
          <span
            className="flex h-5 items-center rounded-md px-1 text-[9.5px] font-bold"
            style={{ background: 'var(--card-hover)', color: 'var(--sleep)' }}
            title="Tidur (RAM dibebaskan)"
          >
            Zz
          </span>
        )}
        <button
          type="button"
          title="Menu akun"
          onClick={openMenu}
          className="flex h-6 w-6 items-center justify-center rounded-md opacity-0 transition-opacity hover:bg-[var(--card-hover)] group-hover:opacity-100"
          style={{ color: 'var(--text-muted)' }}
        >
          <MoreVertical size={14} />
        </button>
      </div>
    </div>
  )
}

function Avatar({ profile, size }: { profile: Profile; size: number }): React.JSX.Element {
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-full font-semibold text-white"
      style={{ width: size, height: size, background: profile.avatarColor, fontSize: size <= 30 ? 11 : 12.5 }}
    >
      {profile.avatarText.slice(0, 2)}
    </span>
  )
}
