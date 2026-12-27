import { useMemo, useState } from 'react'
import { Check } from 'lucide-react'
import { AVATAR_COLORS, deriveAvatarColor, deriveAvatarText } from '../../../shared/constants'
import { createProfileSchema } from '../../../shared/schemas'
import { errorMessage, useAppStore } from '../store/useAppStore'
import { Modal, inputClass, labelClass, primaryBtnClass, secondaryBtnClass } from './Modal'

interface Props {
  mode: 'create' | 'edit'
  profileId?: string
  folderId?: string | null
  onClose: () => void
}

export function ProfileModal({ mode, profileId, folderId, onClose }: Props): React.JSX.Element {
  const data = useAppStore((s) => s.data)
  const createProfile = useAppStore((s) => s.createProfile)
  const updateProfile = useAppStore((s) => s.updateProfile)
  const showToast = useAppStore((s) => s.showToast)

  const existing = mode === 'edit' ? data.profiles.find((p) => p.id === profileId) : undefined

  const [name, setName] = useState(existing?.name ?? '')
  const [avatarText, setAvatarText] = useState(existing?.avatarText ?? '')
  const [avatarTouched, setAvatarTouched] = useState(mode === 'edit')
  const [avatarColor, setAvatarColor] = useState(existing?.avatarColor ?? AVATAR_COLORS[0])
  const [colorTouched, setColorTouched] = useState(mode === 'edit')
  const [targetFolderId, setTargetFolderId] = useState<string | null>(existing ? existing.folderId : (folderId ?? null))
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  // Inisial & warna otomatis mengikuti nama selama pengguna belum mengubah manual.
  const effectiveAvatarText = avatarTouched ? avatarText : deriveAvatarText(name)
  const effectiveAvatarColor = colorTouched ? avatarColor : deriveAvatarColor(name || 'a')

  const palette = useMemo(() => {
    const set = new Set<string>([...AVATAR_COLORS, effectiveAvatarColor])
    return [...set]
  }, [effectiveAvatarColor])

  const submit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    setError(null)
    const parsed = createProfileSchema.safeParse({
      name: name.trim(),
      avatarText: effectiveAvatarText.trim() || '?',
      avatarColor: effectiveAvatarColor,
      folderId: targetFolderId
    })
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Data tidak valid')
      return
    }
    setBusy(true)
    try {
      if (mode === 'create') {
        await createProfile(parsed.data)
        showToast(`Akun “${parsed.data.name}” ditambahkan`, 'success')
      } else if (existing) {
        await updateProfile(existing.id, parsed.data)
        showToast('Profil diperbarui', 'success')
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
      title={mode === 'create' ? 'Tambah Akun Muse' : 'Edit Profil'}
      subtitle={
        mode === 'create'
          ? 'Profil baru langsung membuka https://muse.ai dengan sesi terisolasi.'
          : 'Ubah nama, avatar, atau folder akun.'
      }
      onClose={onClose}
    >
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        {/* Pratinjau avatar */}
        <div className="flex items-center gap-3">
          <span
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-[16px] font-semibold text-white shadow-sm"
            style={{ background: effectiveAvatarColor }}
          >
            {(effectiveAvatarText || '?').slice(0, 2)}
          </span>
          <div className="min-w-0 flex-1">
            <label className={labelClass} style={{ color: 'var(--text-muted)' }}>
              Nama Akun
            </label>
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="mis. nano, taspromo, fajar, nh 15"
              maxLength={80}
              className={inputClass}
              style={{ background: 'var(--input-bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
            />
          </div>
        </div>

        {/* Inisial manual */}
        <div>
          <label className={labelClass} style={{ color: 'var(--text-muted)' }}>
            Inisial Avatar (1–2 huruf, opsional)
          </label>
          <input
            value={avatarTouched ? avatarText : effectiveAvatarText}
            onChange={(e) => {
              setAvatarTouched(true)
              setAvatarText(e.target.value.slice(0, 2))
            }}
            placeholder="Otomatis dari nama"
            maxLength={2}
            className={`${inputClass} w-28 text-center font-semibold uppercase`}
            style={{ background: 'var(--input-bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
          />
        </div>

        {/* Warna avatar */}
        <div>
          <label className={labelClass} style={{ color: 'var(--text-muted)' }}>
            Warna Avatar
          </label>
          <div className="flex flex-wrap gap-2">
            {palette.map((c) => (
              <button
                key={c}
                type="button"
                title={c}
                onClick={() => {
                  setColorTouched(true)
                  setAvatarColor(c)
                }}
                className="flex h-7 w-7 items-center justify-center rounded-full transition-transform hover:scale-110"
                style={{ background: c, boxShadow: effectiveAvatarColor === c ? '0 0 0 2px var(--bg), 0 0 0 4px var(--accent)' : undefined }}
              >
                {effectiveAvatarColor === c && <Check size={13} className="text-white" />}
              </button>
            ))}
            <label
              className="relative flex h-7 w-7 cursor-pointer items-center justify-center overflow-hidden rounded-full border text-[11px]"
              title="Warna kustom"
              style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
            >
              +
              <input
                type="color"
                value={effectiveAvatarColor}
                onChange={(e) => {
                  setColorTouched(true)
                  setAvatarColor(e.target.value.toUpperCase())
                }}
                className="absolute inset-0 cursor-pointer opacity-0"
              />
            </label>
          </div>
        </div>

        {/* Folder */}
        <div>
          <label className={labelClass} style={{ color: 'var(--text-muted)' }}>
            Folder
          </label>
          <select
            value={targetFolderId ?? ''}
            onChange={(e) => setTargetFolderId(e.target.value || null)}
            className={inputClass}
            style={{ background: 'var(--input-bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
          >
            <option value="">Tanpa folder</option>
            {data.folders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </div>

        {error && (
          <div className="rounded-lg px-3 py-2 text-[12px]" style={{ background: 'color-mix(in srgb, var(--danger) 12%, transparent)', color: 'var(--danger)' }}>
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
            type="submit"
            disabled={busy || !name.trim()}
            className={primaryBtnClass(busy || !name.trim())}
            style={{ background: 'var(--accent)' }}
          >
            {busy ? 'Menyimpan…' : mode === 'create' ? 'Tambah & Buka' : 'Simpan Perubahan'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
