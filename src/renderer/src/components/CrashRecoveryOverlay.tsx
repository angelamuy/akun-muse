import { AlertTriangle, RotateCw } from 'lucide-react'
import { useAppStore } from '../store/useAppStore'

export function CrashRecoveryOverlay(): React.JSX.Element {
  const activeProfileId = useAppStore((s) => s.activeProfileId)
  const runtime = useAppStore((s) => s.runtime)
  const data = useAppStore((s) => s.data)
  const profile = data.profiles.find((p) => p.id === activeProfileId)
  const rt = activeProfileId ? runtime[activeProfileId] : undefined

  const reload = (): void => {
    void window.akunMuse.view.navigate('reload')
  }

  return (
    <div className="ambient-stage absolute inset-0 z-20 flex items-center justify-center px-6 animate-fade-in">
      <div
        className="flex w-full max-w-sm flex-col items-center rounded-3xl border px-8 py-8 text-center animate-pop-in"
        style={{ background: 'var(--surface)', borderColor: 'var(--border)', boxShadow: 'var(--shadow)' }}
      >
        <div className="relative mb-5">
          {profile ? (
            <span
              className="flex h-16 w-16 items-center justify-center rounded-full text-[20px] font-bold text-white opacity-90"
              style={{
                background: profile.avatarColor,
                boxShadow: '0 0 0 4px color-mix(in srgb, var(--danger) 18%, transparent)'
              }}
            >
              {profile.avatarText.slice(0, 2)}
            </span>
          ) : (
            <span
              className="flex h-16 w-16 items-center justify-center rounded-full"
              style={{ background: 'color-mix(in srgb, var(--danger) 14%, transparent)', color: 'var(--danger)' }}
            >
              <AlertTriangle size={26} />
            </span>
          )}
          {profile && (
            <span
              className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full border-2 text-white"
              style={{ background: 'var(--danger)', borderColor: 'var(--surface)' }}
            >
              <AlertTriangle size={13} strokeWidth={2.4} />
            </span>
          )}
        </div>

        <h2 className="text-[17px] font-semibold tracking-tight" style={{ color: 'var(--text)' }}>
          Halaman terhenti
        </h2>
        <p className="mt-1.5 text-[12.5px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
          {profile ? `Sesi “${profile.name}”` : 'Akun ini'} berhenti merespons. Akun lain tetap berjalan aman.
        </p>

        <button
          type="button"
          onClick={reload}
          className="mt-6 flex h-10 items-center gap-2 rounded-full px-6 text-[13px] font-semibold text-white transition-all hover:brightness-110 active:scale-[0.985]"
          style={{ background: 'var(--accent)', boxShadow: '0 6px 18px -6px var(--accent-ring)' }}
        >
          <RotateCw size={14} strokeWidth={2.4} />
          Muat Ulang Halaman
        </button>

        {rt?.currentUrl && (
          <span
            className="mt-4 max-w-full truncate rounded-full px-3 py-1 font-mono text-[10.5px]"
            style={{ background: 'var(--surface-subtle)', color: 'var(--text-muted)' }}
            title={rt.currentUrl}
          >
            {rt.currentUrl}
          </span>
        )}
      </div>
    </div>
  )
}
