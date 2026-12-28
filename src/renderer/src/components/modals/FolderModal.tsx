import { useState } from 'react'
import { FolderPlus } from 'lucide-react'
import { errorMessage, useAppStore } from '../../store/useAppStore'
import { Modal, inputClass, labelClass, primaryBtnClass, secondaryBtnClass } from './Modal'

interface Props {
  mode: 'create' | 'edit'
  folderId?: string
  onClose: () => void
}

export function FolderModal({ mode, folderId, onClose }: Props): React.JSX.Element {
  const data = useAppStore((s) => s.data)
  const createFolder = useAppStore((s) => s.createFolder)
  const updateFolder = useAppStore((s) => s.updateFolder)
  const showToast = useAppStore((s) => s.showToast)

  const existing = mode === 'edit' ? data.folders.find((f) => f.id === folderId) : undefined
  const [name, setName] = useState(existing?.name ?? '')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) {
      setError('Nama folder wajib diisi')
      return
    }
    if (trimmed.length > 60) {
      setError('Nama folder maksimal 60 karakter')
      return
    }
    setBusy(true)
    setError(null)
    try {
      if (mode === 'create') {
        await createFolder(trimmed)
        showToast(`Folder “${trimmed}” dibuat`, 'success')
      } else if (existing) {
        await updateFolder(existing.id, { name: trimmed })
        showToast('Folder diperbarui', 'success')
      }
      onClose()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title={mode === 'create' ? 'Folder Baru' : 'Ganti Nama Folder'}
      subtitle="Kelompokkan akun, mis. Utama, Promo, atau Arsip."
      onClose={onClose}
      width={410}
    >
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl"
            style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            <FolderPlus size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <label className={labelClass} style={{ color: 'var(--text-muted)' }}>
              Nama Folder
            </label>
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="mis. Utama, Promo, Seri NH"
              maxLength={60}
              className={inputClass}
            />
          </div>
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
          <button type="submit" disabled={busy || !name.trim()} className={primaryBtnClass(busy || !name.trim())}>
            {busy ? 'Menyimpan…' : mode === 'create' ? 'Buat Folder' : 'Simpan'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
