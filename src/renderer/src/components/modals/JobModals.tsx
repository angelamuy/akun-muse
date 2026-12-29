import { useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { errorMessage, useAppStore } from '../../store/useAppStore'
import { Modal, dangerBtnClass, inputClass, labelClass, primaryBtnClass, secondaryBtnClass } from './Modal'

/** VD-02 & VD-03: Mulai satu giliran video terkelola di seluruh aplikasi. */
export function StartManagedJobModal({
  profileId,
  onClose
}: {
  profileId: string
  onClose: () => void
}): React.JSX.Element {
  const snap = useAppStore((s) => s.snap)
  const navigate = useAppStore((s) => s.navigate)
  const showToast = useAppStore((s) => s.showToast)
  const profile = snap.profiles.find((p) => p.id === profileId)

  const [title, setTitle] = useState('')
  const [promptSummary, setPromptSummary] = useState('')
  const [needsPage, setNeedsPage] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const activeTurn = snap.jobs.find((j) => ['sending', 'processing', 'needs_action', 'uncertain'].includes(j.status))

  const submit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    if (busy || !title.trim()) return
    setBusy(true)
    setError(null)
    try {
      const attemptId = `att-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
      const res = await window.akunMuse.jobs.startManaged({
        attemptId,
        profileId,
        title: title.trim(),
        promptSummary: promptSummary.trim(),
        needsPage,
        serverIndependent: false
      })
      if (!res.ok) {
        setError(res.reason ?? 'Giliran video sedang dipakai.')
        return
      }
      showToast('Giliran video dicatat & halaman dilindungi.', 'success')
      onClose()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title="Catat Giliran Video"
      subtitle={`Profil: ${profile?.alias ?? ''} — hanya 1 giliran video aktif di seluruh aplikasi (VD-02).`}
      onClose={onClose}
    >
      {activeTurn ? (
        <div className="space-y-4">
          <div className="rounded-2xl border p-3.5 text-[12.5px]" style={{ background: 'var(--warn-soft)', borderColor: 'var(--warn)', color: 'var(--warn)' }}>
            Giliran video sedang dipakai oleh <strong>{snap.profiles.find((p) => p.id === activeTurn.profileId)?.alias ?? 'profil lain'}</strong> ({activeTurn.title} · {activeTurn.status}).
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className={secondaryBtnClass} style={{ borderColor: 'var(--border)' }}>
              Tutup
            </button>
            <button
              type="button"
              onClick={() => {
                onClose()
                void navigate('activity', { tab: 'jobs' })
              }}
              className={primaryBtnClass}
            >
              Lihat Pekerjaan
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={(e) => void submit(e)} className="space-y-3.5">
          <div>
            <label className={labelClass} style={{ color: 'var(--text-muted)' }}>
              Judul Pekerjaan
            </label>
            <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="mis. Video Promo Produk A" className={inputClass} />
          </div>
          <div>
            <label className={labelClass} style={{ color: 'var(--text-muted)' }}>
              Ringkasan Singkat (opsional, tidak dikirim ke notifikasi Windows)
            </label>
            <textarea rows={3} value={promptSummary} onChange={(e) => setPromptSummary(e.target.value)} className="input-field w-full rounded-xl border p-3 text-[12.5px]" />
          </div>
          <label className="flex items-center gap-2 text-[12px]">
            <input type="checkbox" checked={needsPage} onChange={(e) => setNeedsPage(e.target.checked)} className="h-4 w-4 accent-[var(--accent)]" />
            <span>Lindungi halaman agar tidak dihibernasi selama pekerjaan berjalan (direkomendasikan tanpa K4)</span>
          </label>
          {error && <div className="rounded-xl px-3 py-2 text-[12px]" style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}>{error}</div>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className={secondaryBtnClass} style={{ borderColor: 'var(--border)' }}>
              Batal
            </button>
            <button type="submit" disabled={busy || !title.trim()} className={primaryBtnClass}>
              {busy ? 'Mencatat…' : 'Catat & Mulai Giliran'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  )
}

/** VD-04: Penanganan hasil pengiriman ambigu secara sadar. */
export function AmbiguousJobModal({ jobId, onClose }: { jobId: string; onClose: () => void }): React.JSX.Element {
  const snap = useAppStore((s) => s.snap)
  const navigate = useAppStore((s) => s.navigate)
  const showToast = useAppStore((s) => s.showToast)
  const job = snap.jobs.find((j) => j.id === jobId)
  const [confirmRisk, setConfirmRisk] = useState(false)

  if (!job) return <></>

  const closeLocally = async (): Promise<void> => {
    await window.akunMuse.jobs.closeAmbiguousAndPrepareNew(job.id)
    showToast('Pencatatan lokal ditutup. Giliran dilepas tanpa menyatakan tugas server batal.', 'info')
    onClose()
  }

  return (
    <Modal title="Hasil Pengiriman Belum Pasti (VD-04)" onClose={onClose} width={480}>
      <div className="space-y-4 text-[12.5px]">
        <div className="flex items-start gap-2.5 rounded-2xl border p-3.5" style={{ background: 'var(--warn-soft)', borderColor: 'var(--warn)', color: 'var(--warn)' }}>
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          <div>
            <strong>Jangan kirim ulang otomatis.</strong> Periksa status pekerjaan <em>“{job.title}”</em> di riwayat resmi Muse terlebih dahulu.
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              onClose()
              void navigate('muse', { profileId: job.profileId })
            }}
            className={primaryBtnClass}
          >
            Buka Riwayat Muse
          </button>
          <button type="button" onClick={onClose} className={secondaryBtnClass} style={{ borderColor: 'var(--border)' }}>
            Tunggu
          </button>
        </div>

        <div className="rounded-xl border p-3" style={{ background: 'var(--sidebar)', borderColor: 'var(--border)' }}>
          <label className="flex items-start gap-2">
            <input type="checkbox" checked={confirmRisk} onChange={(e) => setConfirmRisk(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[var(--danger)]" />
            <span style={{ color: 'var(--text-muted)' }}>
              Saya memahami menutup pencatatan lokal dapat menimbulkan <strong>kemungkinan dua video dan biaya kuota tambahan</strong> jika tugas lama masih berjalan di server.
            </span>
          </label>
          <button
            type="button"
            disabled={!confirmRisk}
            onClick={() => void closeLocally()}
            className={`${dangerBtnClass} mt-3 w-full disabled:opacity-45`}
            style={{ background: 'var(--danger)' }}
          >
            Tutup Pencatatan &amp; Siapkan Percobaan Baru
          </button>
        </div>
      </div>
    </Modal>
  )
}

/** Konfirmasi sebelum memuat ulang atau berpindah ke beranda pada halaman yang dilindungi (PRD 5.3). */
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
        <p style={{ color: 'var(--text-muted)' }}>
          Halaman ini sedang dilindungi karena:
        </p>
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
