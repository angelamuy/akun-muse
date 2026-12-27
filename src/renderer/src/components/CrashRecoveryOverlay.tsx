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
    <div
      className="absolute inset-0 z-20 flex items-center justify-center animate-fade-in"
      style={{ background: 'var(--bg)' }}
    >
      <div
        className="flex max-w-sm flex-col items-center rounded-2xl border px-8 py-7 text-center"
        style={{ background: 'var(--sidebar)', borderColor: 'var(--border)', boxShadow: 'var(--shadow)' }}
      >
        <div
          className="mb-4 flex h-12 w-12 items-center justify-center rounded-full"
          style={{ background: 'color-mix(in srgb, var(--danger) 15%, transparent)', color: 'var(--danger)' }}
        >
          <AlertTriangle size={22} />
        </div>
        <h2 className="text-[16px] font-semibold" style={{ color: 'var(--text)' }}>
          Halaman terhenti
        </h2>
        <p className="mt-1.5 text-[12.5px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
          {profile ? `Akun “${profile.name}”` : 'Akun ini'} berhenti merespons. Akun lain tetap aman.
        </p>
        <button
          type="button"
          onClick={reload}
          className="mt-5 flex items-center gap-2 rounded-xl px-4 py-2 text-[13px] font-semibold text-white transition-transform hover:scale-[1.02] active:scale-[0.99]"
          style={{ background: 'var(--accent)' }}
        >
          <RotateCw size={14} /> Klik untuk muat ulang
        </button>
        {rt?.currentUrl && (
          <span className="mt-3 max-w-full truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {rt.currentUrl}
          </span>
        )}
      </div>
    </div>
  )
}
