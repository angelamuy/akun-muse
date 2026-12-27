import { useEffect, type ReactNode } from 'react'
import { X } from 'lucide-react'

interface ModalProps {
  title: string
  subtitle?: string
  onClose: () => void
  children: ReactNode
  width?: number
}

/** Kerangka modal dasar: backdrop blur + kartu di tengah + tutup via Esc/klik luar. */
export function Modal({ title, subtitle, onClose, children, width = 440 }: ModalProps): React.JSX.Element {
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
      style={{ background: 'var(--overlay)', backdropFilter: 'blur(8px)' }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="flex max-h-[88vh] w-full flex-col overflow-hidden rounded-2xl border animate-pop-in"
        style={{ width, background: 'var(--bg)', borderColor: 'var(--border)', boxShadow: 'var(--shadow)' }}
      >
        <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-4">
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold tracking-tight" style={{ color: 'var(--text)' }}>
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-[12px]" style={{ color: 'var(--text-muted)' }}>
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            title="Tutup (Esc)"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-[var(--card-hover)]"
            style={{ color: 'var(--text-muted)' }}
          >
            <X size={16} />
          </button>
        </div>
        <div className="overflow-y-auto px-5 pb-5">{children}</div>
      </div>
    </div>
  )
}

export const inputClass =
  'h-9 w-full rounded-lg border px-3 text-[13px] outline-none transition-colors focus:border-[var(--accent)]'

export const labelClass = 'mb-1.5 block text-[12px] font-medium'

export function primaryBtnClass(disabled = false): string {
  return `flex h-9 items-center justify-center gap-2 rounded-lg px-4 text-[13px] font-semibold text-white transition-all ${
    disabled ? 'cursor-not-allowed opacity-50' : 'hover:brightness-110 active:scale-[0.99]'
  }`
}

export const secondaryBtnClass =
  'flex h-9 items-center justify-center gap-2 rounded-lg border px-4 text-[13px] font-medium transition-colors hover:bg-[var(--card-hover)]'

export const dangerBtnClass =
  'flex h-9 items-center justify-center gap-2 rounded-lg px-4 text-[13px] font-semibold text-white transition-all hover:brightness-110 active:scale-[0.99]'
