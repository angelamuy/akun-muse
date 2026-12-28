import { Moon, Zap } from 'lucide-react'
import type { Profile } from '../../../shared/types'
import { useRelativeTime } from '../hooks/useRelativeTime'

interface Props {
  profile: Profile
  onWake: () => void
}

export function SleepingState({ profile, onWake }: Props): React.JSX.Element {
  const rel = useRelativeTime(profile.lastOpenedAt)

  return (
    <div className="ambient-stage flex h-full items-center justify-center px-6">
      <div
        className="flex w-full max-w-sm flex-col items-center rounded-3xl border px-8 py-8 text-center animate-pop-in"
        style={{ background: 'var(--surface)', borderColor: 'var(--border)', boxShadow: 'var(--shadow)' }}
      >
        <div className="relative mb-5">
          <span
            className="flex h-16 w-16 items-center justify-center rounded-full text-[20px] font-bold text-white"
            style={{
              background: profile.avatarColor,
              boxShadow: '0 0 0 4px var(--surface-subtle), 0 10px 24px -10px rgb(0 0 0 / 0.35)'
            }}
          >
            {profile.avatarText.slice(0, 2)}
          </span>
          <span
            className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full border-2"
            style={{ background: 'var(--surface-subtle)', borderColor: 'var(--surface)', color: 'var(--sleep)' }}
          >
            <Moon size={13} strokeWidth={2.2} />
          </span>
        </div>

        <span
          className="mb-2.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-wide"
          style={{ background: 'var(--surface-subtle)', color: 'var(--text-muted)' }}
        >
          Mode Hemat RAM
        </span>

        <h2 className="text-[17px] font-semibold tracking-tight" style={{ color: 'var(--text)' }}>
          Akun “{profile.name}” sedang tidur
        </h2>
        <p className="mt-1.5 text-[12.5px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
          Memori sudah dibebaskan dan sesi login tetap tersimpan aman.
          {profile.lastOpenedAt ? ` Terakhir dibuka ${rel}.` : ''}
        </p>

        <button
          type="button"
          onClick={onWake}
          className="btn-primary-gradient mt-6 flex h-10 items-center gap-2 rounded-full px-6 text-[13px] font-semibold"
        >
          <Zap size={14} strokeWidth={2.4} />
          Bangunkan Akun
        </button>
      </div>
    </div>
  )
}
