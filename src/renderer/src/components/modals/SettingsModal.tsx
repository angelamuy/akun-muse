import { useState } from 'react'
import { Lock, Monitor, Moon, Sun } from 'lucide-react'
import {
  MAX_ACTIVE_VIEWS,
  MAX_HIBERNATE_MINUTES,
  MIN_ACTIVE_VIEWS,
  MIN_HIBERNATE_MINUTES
} from '../../../../shared/constants'
import type { ThemeMode } from '../../../../shared/types'
import { errorMessage, useAppStore } from '../../store/useAppStore'
import { Modal, inputClass, labelClass, primaryBtnClass, secondaryBtnClass } from './Modal'

const THEMES: Array<{ value: ThemeMode; label: string; icon: typeof Sun }> = [
  { value: 'light', label: 'Terang', icon: Sun },
  { value: 'dark', label: 'Gelap', icon: Moon },
  { value: 'system', label: 'Sistem', icon: Monitor }
]

const HIBERNATE_PRESETS = [15, 30, 60, 120] as const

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

  const parsedMinutes = Number(hibernateMinutes)

  return (
    <Modal title="Pengaturan" subtitle="Sesuaikan tampilan, penghematan RAM, dan batas akun aktif." onClose={onClose} width={470}>
      <form onSubmit={(e) => void save(e)} className="flex flex-col gap-5">
        {/* Tema — segmented capsule control */}
        <div>
          <label className={labelClass} style={{ color: 'var(--text-muted)' }}>
            Tema Tampilan
          </label>
          <div
            className="grid grid-cols-3 gap-1 rounded-full p-1"
            style={{ background: 'var(--surface-subtle)' }}
          >
            {THEMES.map(({ value, label, icon: Icon }) => {
              const active = settings.theme === value
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => void updateSettings({ theme: value })}
                  className="flex h-9 items-center justify-center gap-2 rounded-full text-[12.5px] font-semibold transition-all"
                  style={
                    active
                      ? { background: 'var(--surface)', color: 'var(--accent)', boxShadow: 'var(--shadow-sm)' }
                      : { color: 'var(--text-muted)' }
                  }
                >
                  <Icon size={14} /> {label}
                </button>
              )
            })}
          </div>
        </div>

        {/* Section Card: Penghematan RAM */}
        <div
          className="flex flex-col gap-4 rounded-2xl border p-4"
          style={{ background: 'var(--sidebar)', borderColor: 'var(--border)' }}
        >
          <div>
            <label className={labelClass} style={{ color: 'var(--text)' }}>
              Tidurkan otomatis setelah diam
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={MIN_HIBERNATE_MINUTES}
                  max={MAX_HIBERNATE_MINUTES}
                  value={hibernateMinutes}
                  onChange={(e) => setHibernateMinutes(e.target.value)}
                  className={`${inputClass} w-24 tabular-nums`}
                />
                <span className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                  menit
                </span>
              </div>
              <div className="ml-auto flex items-center gap-1">
                {HIBERNATE_PRESETS.map((preset) => {
                  const selected = parsedMinutes === preset
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setHibernateMinutes(String(preset))}
                      className="rounded-full border px-2.5 py-1 text-[11px] font-semibold tabular-nums transition-colors"
                      style={
                        selected
                          ? {
                              background: 'var(--accent-soft)',
                              borderColor: 'var(--card-active-border)',
                              color: 'var(--accent)'
                            }
                          : {
                              background: 'var(--surface)',
                              borderColor: 'var(--border)',
                              color: 'var(--text-muted)'
                            }
                      }
                    >
                      {preset}m
                    </button>
                  )
                })}
              </div>
            </div>
            <p className="mt-2 text-[11.5px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              Akun yang tidak sedang tampil akan ditidurkan untuk membebaskan RAM. Default 30 menit.
            </p>
          </div>

          <div className="border-t" style={{ borderColor: 'var(--border)' }} />

          <div>
            <div className="mb-2 flex items-center justify-between">
              <label className="text-[12px] font-semibold" style={{ color: 'var(--text)' }}>
                Maksimal akun aktif serentak
              </label>
              <span
                className="rounded-full px-2.5 py-0.5 text-[11.5px] font-bold tabular-nums"
                style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
              >
                {maxActive} akun
              </span>
            </div>
            <input
              type="range"
              min={MIN_ACTIVE_VIEWS}
              max={MAX_ACTIVE_VIEWS}
              step={1}
              value={maxActive}
              onChange={(e) => setMaxActive(Number(e.target.value))}
              className="w-full accent-[var(--accent)]"
            />
            <div className="mt-1 flex justify-between text-[10.5px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
              <span>{MIN_ACTIVE_VIEWS}</span>
              <span>{MAX_ACTIVE_VIEWS}</span>
            </div>
            <p className="mt-1.5 text-[11.5px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              Saat melebihi batas, akun tidak aktif yang paling lama diam otomatis ditidurkan (LRU).
            </p>
          </div>
        </div>

        {/* URL dasar */}
        <div>
          <label className={labelClass} style={{ color: 'var(--text-muted)' }}>
            URL Layanan
          </label>
          <div
            className="flex h-10 items-center gap-2 rounded-xl border px-3.5 text-[12.5px]"
            style={{ background: 'var(--sidebar)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}
          >
            <Lock size={13} style={{ color: 'var(--online)' }} />
            <span className="truncate font-mono">{settings.baseUrl}</span>
            <span
              className="ml-auto shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium"
              style={{ background: 'var(--surface-subtle)' }}
            >
              Hanya-baca
            </span>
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

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className={secondaryBtnClass}
            style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
          >
            Tutup
          </button>
          <button type="submit" disabled={busy} className={primaryBtnClass(busy)}>
            {busy ? 'Menyimpan…' : 'Simpan Pengaturan'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
