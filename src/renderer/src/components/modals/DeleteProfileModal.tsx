import { useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { errorMessage, useAppStore } from '../../store/useAppStore'
import { Modal, dangerBtnClass, secondaryBtnClass } from './Modal'

/** AK-05 & DT-02: Blokir penghapusan saat ada risiko & pisahkan opsi media/histori. */
export function DeleteProfileModal({
  profileId,
  onClose
}: {
  profileId: string
  onClose: () => void
}): React.JSX.Element {
  const profile = useAppStore((s) => s.snap.profiles.find((p) => p.id === profileId))
  const showToast = useAppStore((s) => s.showToast)
  const [deleteMedia, setDeleteMedia] = useState(false)
  const [deleteHistory, setDeleteHistory] = useState(false)
  const [blocked, setBlocked] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const confirm = async (): Promise<void> => {
    if (!profile) return
    setBusy(true)
    setError(null)
    try {
      const res = await window.akunMuse.profiles.delete(profile.id, { deleteMedia, deleteHistory })
      if (!res.ok) {
        setBlocked(res.blockedReasons ?? ['Profil sedang aktif digunakan'])
        return
      }
      showToast(`Profil “${profile.alias}” dihapus.`, 'success')
      onClose()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title="Hapus Profil?" onClose={onClose} width={440}>
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-2xl border p-3.5" style={{ background: 'var(--danger-soft)', borderColor: 'var(--danger)' }}>
          <AlertTriangle size={18} className="mt-0.5 shrink-0" style={{ color: 'var(--danger)' }} />
          <p className="text-[12.5px] leading-relaxed" style={{ color: 'var(--text)' }}>
            Profil <strong>“{profile?.alias ?? ''}”</strong> beserta sesi login dan cache-nya akan dihapus.
            Media yang disimpan dipertahankan kecuali Anda mencentang opsi di bawah.
          </p>
        </div>

        <label className="flex items-center gap-2 text-[12.5px]">
          <input type="checkbox" checked={deleteMedia} onChange={(e) => setDeleteMedia(e.target.checked)} className="h-4 w-4 accent-[var(--danger)]" />
          <span>Hapus juga media lokal yang terkait dengan profil ini</span>
        </label>
        <label className="flex items-center gap-2 text-[12.5px]">
          <input type="checkbox" checked={deleteHistory} onChange={(e) => setDeleteHistory(e.target.checked)} className="h-4 w-4 accent-[var(--danger)]" />
          <span>Hapus juga histori pekerjaan dan ringkasan statistik profil ini</span>
        </label>

        {blocked.length > 0 && (
          <div className="rounded-xl border p-3 text-[12px]" style={{ background: 'var(--warn-soft)', borderColor: 'var(--warn)', color: 'var(--warn)' }}>
            <strong>Penghapusan diblokir demi keselamatan data:</strong>
            <ul className="mt-1 list-disc pl-4">
              {blocked.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </div>
        )}

        {error && (
          <div className="rounded-xl px-3 py-2 text-[12px]" style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}>
            {error}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={secondaryBtnClass} style={{ borderColor: 'var(--border)' }}>
            Batal
          </button>
          <button type="button" disabled={busy} onClick={() => void confirm()} className={dangerBtnClass} style={{ background: 'var(--danger)' }}>
            {busy ? 'Menghapus…' : 'Hapus Profil'}
          </button>
        </div>
      </div>
    </Modal>
  )
}
