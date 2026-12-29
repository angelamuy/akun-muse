import { useState } from 'react'
import { Check } from 'lucide-react'
import { AVATAR_COLORS, MAX_ALIAS_LEN, PROFILE_ICONS, deriveAvatarColor, type ProfileIconName } from '../../../../shared/constants'
import { errorMessage, useAppStore } from '../../store/useAppStore'
import { ProfileAvatar } from '../ProfileIcon'
import { Modal, inputClass, labelClass, primaryBtnClass, secondaryBtnClass } from './Modal'

export function ProfileModal({
  mode,
  profileId,
  onClose
}: {
  mode: 'create' | 'edit'
  profileId?: string
  onClose: () => void
}): React.JSX.Element {
  const snap = useAppStore((s) => s.snap)
  const showToast = useAppStore((s) => s.showToast)
  const existing = mode === 'edit' ? snap.profiles.find((p) => p.id === profileId) : undefined

  const [alias, setAlias] = useState(existing?.alias ?? '')
  const [avatarColor, setAvatarColor] = useState<string>(
    existing?.avatarColor ?? AVATAR_COLORS[snap.profiles.length % AVATAR_COLORS.length]
  )
  const [colorTouched, setColorTouched] = useState(mode === 'edit')
  const [icon, setIcon] = useState<ProfileIconName>(existing?.icon ?? 'initials')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    const trimmed = alias.trim()
    if (!trimmed || trimmed.length > MAX_ALIAS_LEN) {
      setError(`Alias wajib 1–${MAX_ALIAS_LEN} karakter`)
      return
    }
    setBusy(true)
    setError(null)
    try {
      if (mode === 'create') {
        await window.akunMuse.profiles.create({ alias: trimmed, avatarColor, icon })
        showToast(`Profil “${trimmed}” ditambahkan. Silakan buka Muse untuk login resmi.`, 'success')
      } else if (existing) {
        await window.akunMuse.profiles.update(existing.id, { alias: trimmed, avatarColor, icon })
        showToast('Profil diperbarui.', 'success')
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
      title={mode === 'create' ? 'Tambah Profil' : 'Edit Profil'}
      subtitle="Alias 1–50 karakter, unik tanpa membedakan kapital. Mengganti alias tidak mengubah sesi atau histori."
      onClose={onClose}
    >
      <form onSubmit={(e) => void submit(e)} className="space-y-4">
        <div className="flex items-center gap-3 rounded-2xl border p-3" style={{ background: 'var(--card-active)', borderColor: 'var(--card-active-border)' }}>
          <ProfileAvatar alias={alias.trim() || 'Akun'} color={avatarColor} icon={icon} size={40} />
          <div className="min-w-0">
            <div className="truncate text-[14px] font-semibold" style={{ color: 'var(--accent)' }}>
              {alias.trim() || 'Nama Alias Profil'}
            </div>
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Pratinjau kartu profil ({snap.profiles.length}/20)
            </div>
          </div>
        </div>

        <div>
          <label className={labelClass} style={{ color: 'var(--text-muted)' }}>
            Alias Profil
          </label>
          <input
            autoFocus
            value={alias}
            onChange={(e) => {
              const val = e.target.value
              setAlias(val)
              if (mode === 'create' && !colorTouched && val.trim()) {
                setAvatarColor(deriveAvatarColor(val))
              }
            }}
            maxLength={MAX_ALIAS_LEN}
            placeholder="mis. Studio A, Klien Utama"
            className={inputClass}
          />
        </div>

        <div>
          <label className={labelClass} style={{ color: 'var(--text-muted)' }}>
            Warna
          </label>
          <div className="flex flex-wrap gap-2">
            {AVATAR_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Pilih warna ${c}`}
                onClick={() => {
                  setAvatarColor(c)
                  setColorTouched(true)
                }}
                className="flex h-7 w-7 items-center justify-center rounded-full"
                style={{
                  background: c,
                  boxShadow: avatarColor === c ? '0 0 0 2px var(--surface), 0 0 0 4px var(--accent)' : undefined
                }}
              >
                {avatarColor === c && <Check size={13} className="text-white" strokeWidth={2.8} />}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className={labelClass} style={{ color: 'var(--text-muted)' }}>
            Ikon (P1)
          </label>
          <div className="flex flex-wrap gap-1.5">
            {PROFILE_ICONS.map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => setIcon(name)}
                className="flex h-9 w-9 items-center justify-center rounded-xl border"
                style={
                  icon === name
                    ? { background: 'var(--accent-soft)', borderColor: 'var(--accent)' }
                    : { borderColor: 'var(--border)' }
                }
                title={name}
              >
                <ProfileAvatar alias={alias || 'A'} color={avatarColor} icon={name} size={24} />
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="rounded-xl px-3 py-2 text-[12px] font-medium" style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}>
            {error}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={secondaryBtnClass} style={{ borderColor: 'var(--border)' }}>
            Batal
          </button>
          <button type="submit" disabled={busy || !alias.trim()} className={primaryBtnClass}>
            {busy ? 'Menyimpan…' : mode === 'create' ? 'Tambah Profil' : 'Simpan Perubahan'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
