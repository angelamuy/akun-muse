import { AlertTriangle, RotateCw } from 'lucide-react'
import { useAppStore } from '../store/useAppStore'

export function CrashRecoveryOverlay(): React.JSX.Element {
  const selectedProfileId = useAppStore((s) => s.selectedProfileId)
  const snap = useAppStore((s) => s.snap)
  const profile = snap.profiles.find((p) => p.id === selectedProfileId)
  const rt = selectedProfileId ? snap.runtime[selectedProfileId] : undefined

  const reload = (): void => {
    void window.akunMuse.view.navigate('reload', true)
  }

  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center p-6" style={{ background: 'var(--bg)' }}>
      <div
        className="flex w-full max-w-sm flex-col items-center rounded-3xl border px-8 py-8 text-center"
        style={{ background: 'var(--surface)', borderColor: 'var(--border)', boxShadow: 'var(--shadow)' }}
      >
        <div
          className="mb-4 flex h-14 w-14 items-center justify-center rounded-full"
          style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}
        >
          <AlertTriangle size={24} />
        </div>
        <h2 className="text-[17px] font-bold">Halaman terhenti</h2>
        <p className="mt-1.5 text-[12.5px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
          {profile ? `Sesi “${profile.alias}”` : 'Akun ini'} berhenti merespons. Profil lain tetap aman.
        </p>
        <button
          type="button"
          onClick={reload}
          className="btn-primary mt-5 flex h-9 items-center gap-2 rounded-full px-5 text-[13px] font-semibold"
        >
          <RotateCw size={14} /> Muat Ulang Halaman
        </button>
        {rt?.currentUrl && (
          <span
            className="mt-3 max-w-full truncate rounded-full px-3 py-1 font-mono text-[10.5px]"
            style={{ background: 'var(--surface-subtle)', color: 'var(--text-muted)' }}
          >
            {rt.currentUrl}
          </span>
        )}
      </div>
    </div>
  )
}
