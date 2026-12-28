import { useState } from 'react'
import { AlertTriangle, FolderX } from 'lucide-react'
import { errorMessage, useAppStore } from '../../store/useAppStore'
import { Modal, dangerBtnClass, secondaryBtnClass } from './Modal'

export function ConfirmDeleteProfileModal({ profileId, onClose }: { profileId: string; onClose: () => void }): React.JSX.Element {
  const profile = useAppStore((s) => s.data.profiles.find((p) => p.id === profileId))
  const deleteProfile = useAppStore((s) => s.deleteProfile)
  const showToast = useAppStore((s) => s.showToast)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const confirm = async (): Promise<void> => {
    if (!profile) return
    setBusy(true)
    setError(null)
    try {
      await deleteProfile(profile.id)
      showToast(`Akun “${profile.name}” dihapus`, 'success')
      onClose()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title="Hapus Profil?" onClose={onClose} width={420}>
      <div className="flex flex-col gap-4">
        <div
          className="flex items-start gap-3 rounded-2xl border p-3.5"
          style={{
            background: 'color-mix(in srgb, var(--danger) 8%, transparent)',
            borderColor: 'color-mix(in srgb, var(--danger) 24%, transparent)'
          }}
        >
          <div
            className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
            style={{ background: 'color-mix(in srgb, var(--danger) 16%, transparent)', color: 'var(--danger)' }}
          >
            <AlertTriangle size={17} />
          </div>
          <p className="text-[12.5px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            Akun <span className="font-semibold" style={{ color: 'var(--text)' }}>“{profile?.name ?? ''}”</span> akan dihapus
            beserta seluruh sesi, cookie, cache, dan data partisinya. Anda perlu login ulang jika menambahkannya kembali.
          </p>
        </div>
        {error && (
          <div
            className="rounded-xl px-3.5 py-2 text-[12px] font-medium"
            style={{ background: 'color-mix(in srgb, var(--danger) 12%, transparent)', color: 'var(--danger)' }}
          >
            {error}
          </div>
        )}
        <div className="mt-1 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className={secondaryBtnClass}
            style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
          >
            Batal
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void confirm()}
            className={dangerBtnClass}
            style={{ background: 'var(--danger)' }}
          >
            {busy ? 'Menghapus…' : 'Hapus Profil'}
          </button>
        </div>
      </div>
    </Modal>
  )
}

export function ConfirmDeleteFolderModal({ folderId, onClose }: { folderId: string; onClose: () => void }): React.JSX.Element {
  const folder = useAppStore((s) => s.data.folders.find((f) => f.id === folderId))
  const count = useAppStore((s) => s.data.profiles.filter((p) => p.folderId === folderId).length)
  const deleteFolder = useAppStore((s) => s.deleteFolder)
  const showToast = useAppStore((s) => s.showToast)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const confirm = async (): Promise<void> => {
    if (!folder) return
    setBusy(true)
    setError(null)
    try {
      await deleteFolder(folder.id)
      showToast(`Folder “${folder.name}” dihapus`, 'success')
      onClose()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title="Hapus Folder?" onClose={onClose} width={420}>
      <div className="flex flex-col gap-4">
        <div
          className="flex items-start gap-3 rounded-2xl border p-3.5"
          style={{ background: 'var(--sidebar)', borderColor: 'var(--border)' }}
        >
          <div
            className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
            style={{ background: 'color-mix(in srgb, var(--danger) 14%, transparent)', color: 'var(--danger)' }}
          >
            <FolderX size={17} />
          </div>
          <p className="text-[12.5px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            Folder <span className="font-semibold" style={{ color: 'var(--text)' }}>“{folder?.name ?? ''}”</span> akan dihapus.
            {count > 0
              ? ` ${count} akun di dalamnya tidak ikut terhapus dan akan dipindahkan ke daftar utama.`
              : ' Folder ini kosong.'}
          </p>
        </div>
        {error && (
          <div
            className="rounded-xl px-3.5 py-2 text-[12px] font-medium"
            style={{ background: 'color-mix(in srgb, var(--danger) 12%, transparent)', color: 'var(--danger)' }}
          >
            {error}
          </div>
        )}
        <div className="mt-1 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className={secondaryBtnClass}
            style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
          >
            Batal
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void confirm()}
            className={dangerBtnClass}
            style={{ background: 'var(--danger)' }}
          >
            {busy ? 'Menghapus…' : 'Hapus Folder'}
          </button>
        </div>
      </div>
    </Modal>
  )
}
