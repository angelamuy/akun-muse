import { useState } from 'react'
import type { QuotaStatus, QuotaType, SampleQuality } from '../../../../shared/types'
import { errorMessage, useAppStore } from '../../store/useAppStore'
import { Modal, inputClass, labelClass, primaryBtnClass, secondaryBtnClass } from './Modal'

export function RecordObservationModal({
  profileId,
  initialQuotaType,
  onClose
}: {
  profileId: string
  initialQuotaType: QuotaType
  onClose: () => void
}): React.JSX.Element {
  const profile = useAppStore((s) => s.snap.profiles.find((p) => p.id === profileId))
  const showToast = useAppStore((s) => s.showToast)

  const [quotaType, setQuotaType] = useState<QuotaType>(initialQuotaType)
  const [status, setStatus] = useState<QuotaStatus>('available')
  const [remainingPct, setRemainingPct] = useState('')
  const [usedValue, setUsedValue] = useState('')
  const [capacityValue, setCapacityValue] = useState('')
  const [unit, setUnit] = useState('kredit')
  const [periodRule, setPeriodRule] = useState('daily')
  const [resetLocal, setResetLocal] = useState('')
  const [quality, setQuality] = useState<SampleQuality>('valid')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Jakarta'
      const officialResetAtUtc = resetLocal ? new Date(resetLocal).getTime() : null
      await window.akunMuse.quota.recordObservation({
        profileId,
        quotaType,
        status,
        remainingPct: remainingPct.trim() === '' ? null : Number(remainingPct),
        usedValue: usedValue.trim() === '' ? null : Number(usedValue),
        capacityValue: capacityValue.trim() === '' ? null : Number(capacityValue),
        unit: unit.trim() || null,
        periodRule: periodRule || null,
        officialResetAtUtc: officialResetAtUtc && Number.isFinite(officialResetAtUtc) ? officialResetAtUtc : null,
        timeZone: tz,
        source: 'manual_observation',
        sampleQuality: quality
      })
      showToast('Pengamatan kuota berhasil dicatat.', 'success')
      onClose()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title="Catat Pengamatan Kuota"
      subtitle={`Profil: ${profile?.alias ?? ''} — dipakai selama API kuota resmi Muse (K2) belum terbukti.`}
      onClose={onClose}
    >
      <form onSubmit={(e) => void submit(e)} className="space-y-3.5">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelClass} style={{ color: 'var(--text-muted)' }}>
              Jenis Kuota
            </label>
            <select value={quotaType} onChange={(e) => setQuotaType(e.target.value as QuotaType)} className={inputClass}>
              <option value="general">Kuota Umum</option>
              <option value="video">Kuota Video</option>
            </select>
          </div>
          <div>
            <label className={labelClass} style={{ color: 'var(--text-muted)' }}>
              Status
            </label>
            <select value={status} onChange={(e) => setStatus(e.target.value as QuotaStatus)} className={inputClass}>
              <option value="available">Tersedia</option>
              <option value="limit">Mencapai Limit</option>
              <option value="unknown">Belum diketahui</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className={labelClass} style={{ color: 'var(--text-muted)' }}>
              Sisa % (0–100)
            </label>
            <input type="number" step="0.1" min="0" max="100" value={remainingPct} onChange={(e) => setRemainingPct(e.target.value)} placeholder="Kosong = n/a" className={inputClass} />
          </div>
          <div>
            <label className={labelClass} style={{ color: 'var(--text-muted)' }}>
              Terpakai
            </label>
            <input type="number" min="0" value={usedValue} onChange={(e) => setUsedValue(e.target.value)} placeholder="opsional" className={inputClass} />
          </div>
          <div>
            <label className={labelClass} style={{ color: 'var(--text-muted)' }}>
              Kapasitas
            </label>
            <input type="number" min="1" value={capacityValue} onChange={(e) => setCapacityValue(e.target.value)} placeholder="opsional" className={inputClass} />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelClass} style={{ color: 'var(--text-muted)' }}>
              Satuan
            </label>
            <input value={unit} onChange={(e) => setUnit(e.target.value)} className={inputClass} />
          </div>
          <div>
            <label className={labelClass} style={{ color: 'var(--text-muted)' }}>
              Aturan Periode
            </label>
            <select value={periodRule} onChange={(e) => setPeriodRule(e.target.value)} className={inputClass}>
              <option value="daily">Harian</option>
              <option value="weekly">Mingguan</option>
            </select>
          </div>
        </div>

        <div>
          <label className={labelClass} style={{ color: 'var(--text-muted)' }}>
            Jadwal Reset Resmi (opsional, waktu lokal)
          </label>
          <input type="datetime-local" value={resetLocal} onChange={(e) => setResetLocal(e.target.value)} className={inputClass} />
        </div>

        <div>
          <label className={labelClass} style={{ color: 'var(--text-muted)' }}>
            Kualitas Sampel (untuk Estimasi KU-05)
          </label>
          <select value={quality} onChange={(e) => setQuality(e.target.value as SampleQuality)} className={inputClass}>
            <option value="valid">Valid</option>
            <option value="excluded_topup">Pengisian tambahan (kecualikan)</option>
            <option value="excluded_plan_change">Perubahan paket (kecualikan)</option>
            <option value="excluded_correction">Koreksi data (kecualikan)</option>
          </select>
        </div>

        {error && (
          <div className="rounded-xl px-3 py-2 text-[12px]" style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}>
            {error}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={secondaryBtnClass} style={{ borderColor: 'var(--border)' }}>
            Batal
          </button>
          <button type="submit" disabled={busy} className={primaryBtnClass}>
            {busy ? 'Menyimpan…' : 'Simpan Pengamatan'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
