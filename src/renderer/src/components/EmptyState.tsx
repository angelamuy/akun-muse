import { Lock, Plus, ShieldCheck, Zap } from 'lucide-react'
import { useAppStore } from '../store/useAppStore'
import { BrandMark } from './BrandMark'

const HIGHLIGHTS = [
  { icon: ShieldCheck, label: 'Sesi Terisolasi' },
  { icon: Zap, label: 'Hemat RAM' },
  { icon: Lock, label: 'Login Permanen' }
] as const

export function EmptyState(): React.JSX.Element {
  const setModal = useAppStore((s) => s.setModal)
  return (
    <div className="ambient-stage flex h-full w-full items-center justify-center px-6">
      <div className="flex max-w-lg flex-col items-center text-center animate-pop-in">
        <BrandMark size={60} className="mb-5" />

        <div
          className="mb-3 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold"
          style={{
            background: 'var(--accent-soft)',
            borderColor: 'var(--card-active-border)',
            color: 'var(--accent)'
          }}
        >
          Ruang Kerja Multi-Akun muse.ai
        </div>

        <h1 className="text-[26px] font-bold tracking-tight" style={{ color: 'var(--text)' }}>
          Selamat datang di Akun Muse
        </h1>
        <p className="mt-2.5 max-w-md text-[14px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
          Kelola banyak akun <span className="font-semibold" style={{ color: 'var(--text)' }}>muse.ai</span> dalam satu
          jendela bersih. Cookie dan data tiap akun terpisah penuh — login sekali, tetap masuk selamanya.
        </p>

        <button
          type="button"
          onClick={() => setModal({ type: 'profile', mode: 'create', folderId: null })}
          className="btn-primary-gradient mt-7 flex h-11 items-center gap-2 rounded-full px-6 text-[13.5px] font-semibold"
        >
          <Plus size={17} strokeWidth={2.4} /> Tambah Akun Muse
        </button>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          {HIGHLIGHTS.map(({ icon: Icon, label }) => (
            <span
              key={label}
              className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11.5px] font-medium"
              style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}
            >
              <Icon size={12.5} style={{ color: 'var(--accent)' }} />
              {label}
            </span>
          ))}
        </div>

        <div
          className="mt-6 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-[11.5px]"
          style={{ color: 'var(--text-muted)' }}
        >
          <span className="inline-flex items-center gap-1.5">
            <kbd
              className="rounded-md border px-1.5 py-0.5 font-mono text-[10.5px] font-medium"
              style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
            >
              Ctrl+N
            </kbd>
            tambah akun
          </span>
          <span className="inline-flex items-center gap-1.5">
            <kbd
              className="rounded-md border px-1.5 py-0.5 font-mono text-[10.5px] font-medium"
              style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
            >
              Ctrl+1–9
            </kbd>
            pindah akun
          </span>
          <span className="inline-flex items-center gap-1.5">
            <kbd
              className="rounded-md border px-1.5 py-0.5 font-mono text-[10.5px] font-medium"
              style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
            >
              Ctrl+B
            </kbd>
            sidebar ringkas
          </span>
        </div>
      </div>
    </div>
  )
}
