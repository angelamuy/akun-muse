import { useEffect, type ReactNode } from 'react'
import { X } from 'lucide-react'

interface ModalProps {
  title: string
  subtitle?: string
  onClose: () => void
  children: ReactNode
  width?: number
}

/** Modal ringan tanpa efek backdrop blur berat (PRD UX-01). */
export function Modal({ title, subtitle, onClose, children, width = 460 }: ModalProps): React.JSX.Element {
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
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
      style={{ background: 'var(--scrim)' }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="flex max-h-[90vh] w-full flex-col overflow-hidden rounded-3xl border"
        style={{ width, background: 'var(--surface)', borderColor: 'var(--border)', boxShadow: 'var(--shadow)' }}
      >
        <div className="flex items-start justify-between gap-3 border-b px-5 pb-3.5 pt-4" style={{ borderColor: 'var(--border)' }}>
          <div className="min-w-0">
            <h2 className="text-[15.5px] font-bold tracking-tight" style={{ color: 'var(--text)' }}>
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
            aria-label="Tutup"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full hover:bg-[var(--card-hover)]"
            style={{ background: 'var(--surface-subtle)', color: 'var(--text-muted)' }}
          >
            <X size={15} />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  )
}

export const inputClass = 'input-field h-9.5 w-full rounded-xl border px-3 text-[13px] outline-none'
export const labelClass = 'mb-1 block text-[12px] font-semibold'
export const primaryBtnClass =
  'btn-primary flex h-9 items-center justify-center gap-1.5 rounded-full px-4 text-[12.5px] font-semibold'
export const secondaryBtnClass =
  'flex h-9 items-center justify-center gap-1.5 rounded-full border px-4 text-[12.5px] font-medium hover:bg-[var(--card-hover)]'
export const dangerBtnClass =
  'flex h-9 items-center justify-center gap-1.5 rounded-full px-4 text-[12.5px] font-semibold text-white'
