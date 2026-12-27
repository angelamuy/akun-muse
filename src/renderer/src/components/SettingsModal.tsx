import { useState } from 'react'
import { Monitor, Moon, Sun } from 'lucide-react'
import {
  MAX_ACTIVE_VIEWS,
  MAX_HIBERNATE_MINUTES,
  MIN_ACTIVE_VIEWS,
  MIN_HIBERNATE_MINUTES
} from '../../../shared/constants'
import type { ThemeMode } from '../../../shared/types'
import { errorMessage, useAppStore } from '../store/useAppStore'
import { Modal, inputClass, labelClass, primaryBtnClass, secondaryBtnClass } from './Modal'

const THEMES: Array<{ value: ThemeMode; label: string; icon: typeof Sun }> = [
  { value: 'light', label: 'Terang', icon: Sun },
  { value: 'dark', label: 'Gelap', icon: Moon },
  { value: 'system', label: 'Sistem', icon: Monitor }
]

export function SettingsModal({ onClose }: { onClose: () => void }): React.JSX.Element {
  const settings = useAppStore((s) => s.data.settings)
  const updateSettings = useAppStore((s) => s.updateSettings)
  const showToast = useAppStore((s) => s.showToast)

  const [hibernateMinutes, setHibernateMinutes] = useState(String(settings.defaultHibernateMinutes))
  const [maxActive, setMaxActive] = useState(settings.maxActiveViews)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const save = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    const minutes = Number(hibernateMinutes)
    if (!Number.isInteger(minutes) || minutes < MIN_HIBERNATE_MINUTES || minutes > MAX_HIBERNATE_MINUTES) {
      setError(`Waktu hibernasi harus bilangan bulat ${MIN_HIBERNATE_MINUTES}–${MAX_HIBERNATE_MINUTES} menit`)
      return
    }
    setBusy(true)
    setError(null)
    try {
      await updateSettings({ defaultHibernateMinutes: minutes, maxActiveViews: maxActive })
      showToast('Pengaturan disimpan', 'success')
      onClose()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title="Pengaturan" subtitle="Sesuaikan tema, penghematan RAM, dan batas akun aktif." onClose={onClose} width={460}>
      <form onSubmit={(e) => void save(e)} className="flex flex-col gap-5">
        {/* Tema */}
        <div>
          <label className={labelClass} style={{ color: 'var(--text-muted)' }}>
            Tema Tampilan
          </label>
          <div className="grid grid-cols-3 gap-2">
            {THEMES.map(({ value, label, icon: Icon }) => {
              const active = settings.theme === value
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => void updateSettings({ theme: value })}
                  className="flex h-10 items-center justify-center gap-2 rounded-lg border text-[12.5px] font-medium transition-colors"
                  style={
                    active
                      ? { background: 'var(--card-active)', borderColor: 'var(--accent)', color: 'var(--text)' }
                      : { background: 'transparent', borderColor: 'var(--border)', color: 'var(--text-muted)' }
                  }
                >
                  <Icon size={15} /> {label}
                </button>
              )
            })}
          </div>
        </div>

        {/* Auto-hibernate */}
        <div>
          <label className={labelClass} style={{ color: 'var(--text-muted)' }}>
            Tidurkan otomatis setelah diam selama (menit)
          </label>
          <input
            type="number"
            min={MIN_HIBERNATE_MINUTES}
            max={MAX_HIBERNATE_MINUTES}
            value={hibernateMinutes}
            onChange={(e) => setHibernateMinutes(e.target.value)}
            className={`${inputClass} w-32 tabular-nums`}
            style={{ background: 'var(--input-bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
          />
          <p className="mt-1.5 text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
            Akun yang tidak sedang tampil dan tidak dibuka selama waktu ini akan ditidurkan (RAM dibebaskan). Default 30 menit.
          </p>
        </div>

        {/* LRU cap */}
        <div>
          <label className={labelClass} style={{ color: 'var(--text-muted)' }}>
            Maksimal akun aktif serentak di memori: <span className="font-semibold tabular-nums" style={{ color: 'var(--text)' }}>{maxActive}</span>
          </label>
          <input
            type="range"
            min={MIN_ACTIVE_VIEWS}
            max={MAX_ACTIVE_VIEWS}
            step={1}
            value={maxActive}
            onChange={(e) => setMaxActive(Number(e.target.value))}
            className="w-full accent-[var(--accent)]"
          />
          <div className="flex justify-between text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
            <span>{MIN_ACTIVE_VIEWS}</span>
            <span>{MAX_ACTIVE_VIEWS}</span>
          </div>
          <p className="mt-1 text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
            Jika membuka akun melebihi batas ini, akun tidak aktif yang paling lama diam otomatis ditidurkan.
          </p>
        </div>

        {/* URL dasar */}
        <div>
          <label className={labelClass} style={{ color: 'var(--text-muted)' }}>
            URL Layanan
          </label>
          <input
            value={settings.baseUrl}
            readOnly
            className={`${inputClass} opacity-70`}
            style={{ background: 'var(--input-bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
          />
        </div>

        {error && (
          <div className="rounded-lg px-3 py-2 text-[12px]" style={{ background: 'color-mix(in srgb, var(--danger) 12%, transparent)', color: 'var(--danger)' }}>
            {error}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={secondaryBtnClass} style={{ borderColor: 'var(--border)', color: 'var(--text)' }}>
            Tutup
          </button>
          <button type="submit" disabled={busy} className={primaryBtnClass(busy)} style={{ background: 'var(--accent)' }}>
            {busy ? 'Menyimpan…' : 'Simpan'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
