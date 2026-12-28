import { useMemo, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { AVATAR_COLORS, deriveAvatarColor, deriveAvatarText } from '../../../../shared/constants'
import { createProfileSchema } from '../../../../shared/schemas'
import { errorMessage, useAppStore } from '../../store/useAppStore'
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
  const selectedFolderName = targetFolderId ? data.folders.find((f) => f.id === targetFolderId)?.name : null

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
          : 'Ubah nama, inisial, warna avatar, atau folder akun.'
      }
      onClose={onClose}
    >
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        {/* Live Preview Card */}
        <div
          className="flex items-center gap-3 rounded-2xl border px-3.5 py-3"
          style={{ background: 'var(--card-active)', borderColor: 'var(--card-active-border)' }}
        >
          <div className="relative shrink-0">
            <span
              className="flex h-10 w-10 items-center justify-center rounded-full text-[14px] font-bold text-white"
              style={{
                background: effectiveAvatarColor,
                boxShadow: '0 0 0 2px var(--card-active), 0 0 0 3.5px var(--accent)'
              }}
            >
              {(effectiveAvatarText || '?').slice(0, 2)}
            </span>
            <span
              className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full"
              style={{ background: 'var(--online)', border: '2px solid var(--surface)' }}
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[13.5px] font-semibold" style={{ color: 'var(--accent)' }}>
              {name.trim() || 'Nama Akun'}
            </div>
            <div className="mt-0.5 truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>
              <span style={{ color: 'var(--online)' }}>Sedang aktif</span>
              {selectedFolderName ? ` · ${selectedFolderName}` : ' · Daftar utama'}
            </div>
          </div>
          <span
            className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold"
            style={{ background: 'var(--surface)', color: 'var(--text-muted)' }}
          >
            Pratinjau
          </span>
        </div>

        {/* Nama & Inisial */}
        <div className="grid grid-cols-[1fr_88px] gap-3">
          <div>
            <label className={labelClass} style={{ color: 'var(--text-muted)' }}>
              Nama Akun
            </label>
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="mis. nano, taspromo, fajar"
              maxLength={80}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass} style={{ color: 'var(--text-muted)' }}>
              Inisial
            </label>
            <input
              value={avatarTouched ? avatarText : effectiveAvatarText}
              onChange={(e) => {
                setAvatarTouched(true)
                setAvatarText(e.target.value.slice(0, 2))
              }}
              placeholder="Auto"
              maxLength={2}
              className={`${inputClass} text-center font-bold uppercase`}
            />
          </div>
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
                style={{
                  background: c,
                  boxShadow:
                    effectiveAvatarColor === c ? '0 0 0 2px var(--surface), 0 0 0 4px var(--accent)' : undefined
                }}
              >
                {effectiveAvatarColor === c && <Check size={13} strokeWidth={2.8} className="text-white" />}
              </button>
            ))}
            <label
              className="relative flex h-7 w-7 cursor-pointer items-center justify-center overflow-hidden rounded-full border text-[13px] font-medium transition-colors hover:bg-[var(--card-hover)]"
              title="Warna kustom"
              style={{ borderColor: 'var(--border-strong)', color: 'var(--text-muted)' }}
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
          <div className="relative">
            <select
              value={targetFolderId ?? ''}
              onChange={(e) => setTargetFolderId(e.target.value || null)}
              className={`${inputClass} appearance-none pr-9`}
            >
              <option value="">Tanpa folder</option>
              {data.folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
            <ChevronDown
              size={15}
              className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
              style={{ color: 'var(--text-muted)' }}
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
          <button
            type="submit"
            disabled={busy || !name.trim()}
            className={primaryBtnClass(busy || !name.trim())}
          >
            {busy ? 'Menyimpan…' : mode === 'create' ? 'Tambah & Buka' : 'Simpan Perubahan'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
