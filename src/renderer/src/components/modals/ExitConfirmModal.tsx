import { AlertTriangle } from 'lucide-react'
import type { ExitRiskItem } from '../../../../shared/types'
import { Modal, dangerBtnClass, primaryBtnClass, secondaryBtnClass } from './Modal'

/** RC-01: Konfirmasi keluar bila ada risiko nyata (Keep Awake saja tidak memicu dialog ini). */
export function ExitConfirmModal({
  risks,
  onClose
}: {
  risks: ExitRiskItem[]
  onClose: () => void
}): React.JSX.Element {
  const act = (action: 'cancel' | 'minimize' | 'quit'): void => {
    onClose()
    void window.akunMuse.window.confirmExit(action)
  }

  return (
    <Modal title="Ada Aktivitas yang Berisiko Terputus" onClose={onClose} width={460}>
      <div className="space-y-4 text-[12.5px]">
        <div className="flex items-start gap-2.5 rounded-2xl border p-3.5" style={{ background: 'var(--warn-soft)', borderColor: 'var(--warn)', color: 'var(--warn)' }}>
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          <p>
            Keluar sekarang dapat menghentikan pekerjaan yang belum selesai atau kehilangan perubahan belum tersimpan. Pemantauan lokal berhenti setelah keluar.
          </p>
        </div>

        <div className="max-h-52 space-y-2 overflow-y-auto">
          {risks.map((item) => (
            <div key={item.profileId} className="rounded-xl border px-3 py-2" style={{ background: 'var(--sidebar)', borderColor: 'var(--border)' }}>
              <div className="font-semibold">{item.alias}</div>
              <div style={{ color: 'var(--text-muted)' }}>{item.reasons.join(' · ')}</div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" onClick={() => act('cancel')} className={primaryBtnClass}>
            Kembali ke Pekerjaan
          </button>
          <button type="button" onClick={() => act('minimize')} className={secondaryBtnClass} style={{ borderColor: 'var(--border)' }}>
            Minimalkan
          </button>
          <button type="button" onClick={() => act('quit')} className={dangerBtnClass} style={{ background: 'var(--danger)' }}>
            Tetap Keluar
          </button>
        </div>
      </div>
    </Modal>
  )
}
