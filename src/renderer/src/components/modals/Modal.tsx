import { useEffect, type ReactNode } from 'react'
import { X } from 'lucide-react'

interface ModalProps {
  title: string
  subtitle?: string
  onClose: () => void
  children: ReactNode
  width?: number
}

/** Kerangka modal dasar bergaya Meta × muse.ai: elevated card, header bersih, tutup via Esc/klik luar. */
export function Modal({ title, subtitle, onClose, children, width = 450 }: ModalProps): React.JSX.Element {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 animate-fade-in"
      style={{ background: 'var(--overlay)', backdropFilter: 'blur(10px)' }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="flex max-h-[88vh] w-full flex-col overflow-hidden rounded-3xl border animate-pop-in"
        style={{ width, background: 'var(--surface)', borderColor: 'var(--border)', boxShadow: 'var(--shadow)' }}
      >
        <div
          className="flex items-start justify-between gap-3 border-b px-6 pb-4 pt-5"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="min-w-0">
            <h2 className="text-[16px] font-semibold tracking-tight" style={{ color: 'var(--text)' }}>
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-[12.5px] leading-snug" style={{ color: 'var(--text-muted)' }}>
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            title="Tutup (Esc)"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-[var(--card-hover)]"
            style={{ background: 'var(--surface-subtle)', color: 'var(--text-muted)' }}
          >
            <X size={15} />
          </button>
        </div>
        <div className="overflow-y-auto px-6 py-5">{children}</div>
      </div>
    </div>
  )
}

export const inputClass = 'input-field h-10 w-full rounded-xl border px-3.5 text-[13px] outline-none'

export const labelClass = 'mb-1.5 block text-[12px] font-semibold'

export function primaryBtnClass(disabled = false): string {
  return `btn-primary-gradient flex h-9 items-center justify-center gap-2 rounded-full px-5 text-[13px] font-semibold ${
    disabled ? 'cursor-not-allowed opacity-50' : ''
  }`
}

export const secondaryBtnClass =
  'flex h-9 items-center justify-center gap-2 rounded-full border px-4 text-[13px] font-medium transition-colors hover:bg-[var(--card-hover)]'

export const dangerBtnClass =
  'flex h-9 items-center justify-center gap-2 rounded-full px-5 text-[13px] font-semibold text-white transition-all hover:brightness-110 active:scale-[0.985] disabled:opacity-50'
