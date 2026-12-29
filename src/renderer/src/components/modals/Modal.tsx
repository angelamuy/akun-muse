import { useEffect, type ReactNode } from 'react'
import { X } from 'lucide-react'

interface ModalProps {
  title: string
  subtitle?: string
  onClose: () => void
  children: ReactNode
  width?: number
}

/** Modal ringan tanpa efek backdrop blur berat (Akun Muse v3.3.0). */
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
        className="flex max-h-[90vh] w-full flex-col overflow-hidden rounded-xl border"
        style={{ width, background: 'var(--surface)', borderColor: 'var(--border)', boxShadow: 'var(--shadow)' }}
      >
        <div className="flex items-start justify-between gap-3 border-b px-5 pb-3.5 pt-4" style={{ borderColor: 'var(--border)' }}>
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold tracking-[-0.01em]" style={{ color: 'var(--text)' }}>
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
            className="flex h-7.5 w-7.5 shrink-0 items-center justify-center rounded-lg hover:bg-[var(--card-hover)]"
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

export const inputClass = 'input-field h-9 w-full rounded-lg border px-3 text-[13px] outline-none'
export const labelClass = 'mb-1 block text-[12px] font-medium'
export const primaryBtnClass =
  'btn-primary flex h-9 items-center justify-center gap-1.5 rounded-lg px-4 text-[12.5px] font-semibold'
export const secondaryBtnClass =
  'flex h-9 items-center justify-center gap-1.5 rounded-lg border px-4 text-[12.5px] font-medium hover:bg-[var(--card-hover)]'
export const dangerBtnClass =
  'flex h-9 items-center justify-center gap-1.5 rounded-lg px-4 text-[12.5px] font-semibold text-white'
