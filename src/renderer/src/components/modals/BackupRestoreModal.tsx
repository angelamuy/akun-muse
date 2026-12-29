import { useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { useAppStore } from '../../store/useAppStore'
import { Modal, primaryBtnClass, secondaryBtnClass } from './Modal'

export function ReloadRiskModal({
  action = 'reload',
  reasons,
  onClose
}: {
  action?: 'back' | 'forward' | 'reload' | 'hard-reload' | 'home'
  reasons: string[]
  onClose: () => void
}): React.JSX.Element {
  const isHome = action === 'home'
  const isHard = action === 'hard-reload'
  const title = isHome ? 'Kembali ke Beranda Berisiko?' : isHard ? 'Muat Ulang Keras Berisiko?' : 'Muat Ulang Halaman Berisiko?'
  const confirmLabel = isHome ? 'Tetap ke Beranda' : isHard ? 'Tetap Muat Ulang Keras' : 'Tetap Muat Ulang'

  return (
    <Modal title={title} onClose={onClose} width={420}>
      <div className="space-y-4 text-[12.5px]">
        <p style={{ color: 'var(--text-muted)' }}>Halaman Muse ini sedang dilindungi karena:</p>
        <ul className="list-disc pl-5 font-medium">
          {reasons.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={primaryBtnClass}>
            Kembali ke Halaman
          </button>
          <button
            type="button"
            onClick={() => {
              onClose()
              void window.akunMuse.view.navigate(action, true)
            }}
            className={secondaryBtnClass}
            style={{ borderColor: 'var(--danger)', color: 'var(--danger)' }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  )
}

export function BackupRestoreModal({ onClose }: { onClose: () => void }): React.JSX.Element {
  const backups = useAppStore((s) => s.snap.backups)
  const [tab, setTab] = useState<'restore' | 'export'>('restore')
  const [passphrase, setPassphrase] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [backupId, setBackupId] = useState(backups[0]?.id ?? '')
  const [restoreProfiles, setRestoreProfiles] = useState(true)
  const [restoreStudio, setRestoreStudio] = useState(true)
  const [restoreSettings, setRestoreSettings] = useState(false)

  const selectedId = backupId || backups[0]?.id || ''

  const handleRestore = async (): Promise<void> => {
    if (!selectedId) return
    setBusy(true)
    setMessage(null)
    try {
      const res = await window.akunMuse.backup.restore(selectedId, {
        passphrase: passphrase || undefined,
        profiles: restoreProfiles,
        studio: restoreStudio,
        settings: restoreSettings
      })
      setMessage(res.message)
    } finally {
      setBusy(false)
    }
  }

  const handleExport = async (): Promise<void> => {
    setBusy(true)
    setMessage(null)
    try {
      const res = await window.akunMuse.backup.exportEncryptedDialog({
        includeMediaIds: [],
        passphrase
      })
      setMessage(res.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title="Cadangan & Pemulihan"
      subtitle="Sesi login & cookie tidak pernah disimpan dalam file cadangan."
      onClose={onClose}
      width={520}
    >
      <div className="space-y-4 text-[12.5px]">
        <div className="flex gap-1 rounded-full p-1" style={{ background: 'var(--surface-subtle)' }}>
          <button
            type="button"
            onClick={() => setTab('restore')}
            className="flex-1 rounded-full py-1.5 font-semibold"
            style={
              tab === 'restore'
                ? { background: 'var(--surface)', color: 'var(--accent)', boxShadow: 'var(--shadow-sm)' }
                : { color: 'var(--text-muted)' }
            }
          >
            Pulihkan Selektif
          </button>
          <button
            type="button"
            onClick={() => setTab('export')}
            className="flex-1 rounded-full py-1.5 font-semibold"
            style={
              tab === 'export'
                ? { background: 'var(--surface)', color: 'var(--accent)', boxShadow: 'var(--shadow-sm)' }
                : { color: 'var(--text-muted)' }
            }
          >
            Ekspor Terenkripsi
          </button>
        </div>

        {tab === 'restore' ? (
          <div className="space-y-3">
            {backups.length === 0 ? (
              <p style={{ color: 'var(--text-muted)' }}>Belum ada cadangan tersimpan.</p>
            ) : (
              <select
                value={selectedId}
                onChange={(e) => setBackupId(e.target.value)}
                className="input-field h-9 w-full rounded-xl border px-3"
              >
                {backups.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.kind.toUpperCase()} · {new Date(b.createdAtUtc).toLocaleString('id-ID')} {b.encrypted ? '(Terenkripsi)' : ''}
                  </option>
                ))}
              </select>
            )}
            <div className="flex flex-wrap gap-3">
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={restoreProfiles} onChange={(e) => setRestoreProfiles(e.target.checked)} />
                Daftar Akun
              </label>
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={restoreStudio} onChange={(e) => setRestoreStudio(e.target.checked)} />
                Proyek &amp; Shot Studio
              </label>
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={restoreSettings} onChange={(e) => setRestoreSettings(e.target.checked)} />
                Pengaturan
              </label>
            </div>
            <input
              type="password"
              value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)}
              placeholder="Kata sandi (bila cadangan terenkripsi)"
              className="input-field h-9 w-full rounded-xl border px-3"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={onClose} className={secondaryBtnClass} style={{ borderColor: 'var(--border)' }}>
                Tutup
              </button>
              <button type="button" disabled={busy || !selectedId} onClick={() => void handleRestore()} className={primaryBtnClass}>
                {busy ? 'Memulihkan…' : 'Pulihkan Sekarang'}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-start gap-2 rounded-xl border p-3" style={{ background: 'var(--warn-soft)', borderColor: 'var(--warn)', color: 'var(--warn)' }}>
              <AlertTriangle size={15} className="mt-0.5 shrink-0" />
              <span>Ekspor dilindungi enkripsi AES-256-GCM. Simpan kata sandi Anda dengan aman.</span>
            </div>
            <input
              type="password"
              value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)}
              placeholder="Kata sandi enkripsi (min. 6 karakter)"
              className="input-field h-9 w-full rounded-xl border px-3"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={onClose} className={secondaryBtnClass} style={{ borderColor: 'var(--border)' }}>
                Tutup
              </button>
              <button type="button" disabled={busy || passphrase.length < 6} onClick={() => void handleExport()} className={primaryBtnClass}>
                {busy ? 'Menyimpan…' : 'Ekspor File Terenkripsi'}
              </button>
            </div>
          </div>
        )}

        {message && (
          <div className="rounded-xl border px-3 py-2 text-[12px]" style={{ background: 'var(--accent-soft)', borderColor: 'var(--accent)', color: 'var(--accent)' }}>
            {message}
          </div>
        )}
      </div>
    </Modal>
  )
}
