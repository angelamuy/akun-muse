import { AlertTriangle, FolderOpen } from 'lucide-react'
import type { RecoveryInfo } from '../../../shared/types'

/** RC-02: Layar pemulihan non-destruktif saat basis data lokal korup (tidak pernah reset otomatis ke kosong). */
export function DbRecoveryScreen({ recovery }: { recovery: RecoveryInfo }): React.JSX.Element {
  return (
    <div className="flex h-full w-full items-center justify-center p-6" style={{ background: 'var(--bg)', color: 'var(--text)' }}>
      <div className="max-w-lg rounded-3xl border p-8 text-center" style={{ background: 'var(--surface)', borderColor: 'var(--danger)', boxShadow: 'var(--shadow)' }}>
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full" style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}>
          <AlertTriangle size={26} />
        </div>
        <h1 className="text-[20px] font-bold">Basis Data Lokal Memerlukan Pemulihan</h1>
        <p className="mt-2 text-[13px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
          Aplikasi tidak menulis ke berkas yang rusak dan tidak mereset data Anda ke kondisi kosong.
          {recovery.corruptReason ? ` Alasan: ${recovery.corruptReason}` : ''}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={() => void window.akunMuse.workspace.openFolder('backups')}
            className="btn-primary flex h-9 items-center gap-2 rounded-full px-5 text-[12.5px] font-semibold"
          >
            <FolderOpen size={14} /> Buka Folder Cadangan
          </button>
          <button
            type="button"
            onClick={() => void window.akunMuse.workspace.openFolder('data')}
            className="flex h-9 items-center gap-2 rounded-full border px-4 text-[12.5px] font-semibold hover:bg-[var(--card-hover)]"
            style={{ borderColor: 'var(--border)' }}
          >
            Buka Folder Data
          </button>
        </div>
      </div>
    </div>
  )
}
