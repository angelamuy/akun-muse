import { Plus } from 'lucide-react'
import { useAppStore } from '../store/useAppStore'

export function EmptyState(): React.JSX.Element {
  const setModal = useAppStore((s) => s.setModal)
  return (
    <div className="flex h-full w-full items-center justify-center px-6">
      <div className="flex max-w-md flex-col items-center text-center">
        <div
          className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl text-2xl font-bold text-white shadow-lg"
          style={{ background: 'linear-gradient(135deg, #6366F1, #8B5CF6)' }}
        >
          M
        </div>
        <h1 className="text-[22px] font-semibold tracking-tight" style={{ color: 'var(--text)' }}>
          Selamat datang di Akun Muse
        </h1>
        <p className="mt-2 text-[13.5px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
          Kelola banyak akun <span className="font-medium">muse.ai</span> dalam satu jendela. Setiap akun punya sesi
          terisolasi sendiri — login sekali, tetap masuk selamanya.
        </p>
        <button
          type="button"
          onClick={() => setModal({ type: 'profile', mode: 'create', folderId: null })}
          className="mt-6 flex items-center gap-2 rounded-xl px-5 py-2.5 text-[13.5px] font-semibold text-white shadow-md transition-transform hover:scale-[1.02] active:scale-[0.99]"
          style={{ background: 'var(--accent)' }}
        >
          <Plus size={16} /> Tambah Akun Muse
        </button>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
          <span>
            <kbd className="rounded border px-1.5 py-0.5 font-mono text-[10.5px]" style={{ borderColor: 'var(--border)' }}>Ctrl + N</kbd>{' '}
            tambah akun
          </span>
          <span>
            <kbd className="rounded border px-1.5 py-0.5 font-mono text-[10.5px]" style={{ borderColor: 'var(--border)' }}>Ctrl + 1–9</kbd>{' '}
            pindah akun
          </span>
          <span>
            <kbd className="rounded border px-1.5 py-0.5 font-mono text-[10.5px]" style={{ borderColor: 'var(--border)' }}>Ctrl + B</kbd>{' '}
            sidebar ringkas
          </span>
        </div>
      </div>
    </div>
  )
}
