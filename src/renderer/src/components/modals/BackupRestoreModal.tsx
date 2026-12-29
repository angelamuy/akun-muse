import { useState } from 'react'
import { useAppStore } from '../../store/useAppStore'
import { Modal, inputClass, labelClass, primaryBtnClass, secondaryBtnClass } from './Modal'

/** BK-02 & BK-03: Ekspor terenkripsi AES-256-GCM & pemulihan selektif. */
export function BackupRestoreModal({ onClose }: { onClose: () => void }): React.JSX.Element {
  const snap = useAppStore((s) => s.snap)
  const showToast = useAppStore((s) => s.showToast)

  const [selectedId, setSelectedId] = useState(snap.backups[0]?.id ?? '')
  const [passphrase, setPassphrase] = useState('')
  const [exportPass, setExportPass] = useState('')
  const [restoreProfiles, setRestoreProfiles] = useState(true)
  const [restoreStats, setRestoreStats] = useState(true)
  const [restoreDrafts, setRestoreDrafts] = useState(true)
  const [restoreSettings, setRestoreSettings] = useState(true)
  const [msg, setMsg] = useState<string | null>(null)

  const doRestore = async (): Promise<void> => {
    if (!selectedId) return
    const res = await window.akunMuse.backup.restore(selectedId, {
      passphrase: passphrase || undefined,
      profiles: restoreProfiles,
      stats: restoreStats,
      drafts: restoreDrafts,
      settings: restoreSettings
    })
    setMsg(res.message)
    showToast(res.message, res.ok ? 'success' : 'error')
  }

  const doEncryptedExport = async (): Promise<void> => {
    if (exportPass.length < 6) {
      setMsg('Kata sandi ekspor minimal 6 karakter.')
      return
    }
    const res = await window.akunMuse.backup.exportEncryptedDialog({
      includeMediaIds: [],
      passphrase: exportPass
    })
    setMsg(res.message)
    if (res.ok) showToast(res.message, 'success')
  }

  return (
    <Modal title="Cadangan & Pemulihan Selektif" subtitle="Cadangan tidak memuat sesi login atau kredensial." onClose={onClose} width={520}>
      <div className="space-y-4 text-[12.5px]">
        <div>
          <h3 className="mb-2 font-bold">Pulihkan dari Cadangan Tersimpan ({snap.backups.length})</h3>
          {snap.backups.length === 0 ? (
            <p style={{ color: 'var(--text-muted)' }}>Belum ada cadangan.</p>
          ) : (
            <div className="space-y-2">
              <select value={selectedId} onChange={(e) => setSelectedId(e.target.value)} className={inputClass}>
                {snap.backups.map((b) => (
                  <option key={b.id} value={b.id}>
                    {new Date(b.createdAtUtc).toLocaleString('id-ID')} · {b.kind} {b.encrypted ? '(terenkripsi)' : ''}
                  </option>
                ))}
              </select>
              <div className="flex flex-wrap gap-3 text-[12px]">
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" checked={restoreProfiles} onChange={(e) => setRestoreProfiles(e.target.checked)} /> Profil
                </label>
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" checked={restoreStats} onChange={(e) => setRestoreStats(e.target.checked)} /> Statistik
                </label>
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" checked={restoreDrafts} onChange={(e) => setRestoreDrafts(e.target.checked)} /> Draf
                </label>
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" checked={restoreSettings} onChange={(e) => setRestoreSettings(e.target.checked)} /> Pengaturan
                </label>
              </div>
              <input type="password" value={passphrase} onChange={(e) => setPassphrase(e.target.value)} placeholder="Kata sandi (jika terenkripsi)" className={inputClass} />
              <button type="button" onClick={() => void doRestore()} className={primaryBtnClass}>
                Pulihkan Selektif
              </button>
            </div>
          )}
        </div>

        <div className="border-t pt-4" style={{ borderColor: 'var(--border)' }}>
          <h3 className="mb-1.5 font-bold">Ekspor Cadangan Terenkripsi (AES-256-GCM)</h3>
          <label className={labelClass} style={{ color: 'var(--text-muted)' }}>
            Kata sandi enkripsi (minimal 6 karakter)
          </label>
          <div className="flex gap-2">
            <input type="password" value={exportPass} onChange={(e) => setExportPass(e.target.value)} className={inputClass} />
            <button type="button" onClick={() => void doEncryptedExport()} className={secondaryBtnClass} style={{ borderColor: 'var(--border)' }}>
              Ekspor…
            </button>
          </div>
        </div>

        {msg && (
          <div className="rounded-xl p-3 text-[12px]" style={{ background: 'var(--sidebar)', color: 'var(--text)' }}>
            {msg}
          </div>
        )}
      </div>
    </Modal>
  )
}
