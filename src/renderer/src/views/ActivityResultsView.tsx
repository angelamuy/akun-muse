import { useEffect, useRef, useState } from 'react'
import {
  Bell,
  Check,
  Clapperboard,
  Copy,
  FilePlus2,
  FolderOpen,
  Link2,
  Plus,
  Trash2
} from 'lucide-react'
import { useAppStore } from '../store/useAppStore'

const JOB_STATUS_LABELS: Record<string, string> = {
  draft: 'Draf',
  sending: 'Mengirim',
  processing: 'Diproses',
  needs_action: 'Perlu Tindakan',
  uncertain: 'Belum Pasti',
  completed: 'Selesai',
  rejected_or_failed: 'Gagal / Ditolak',
  closed_locally: 'Ditutup Lokal'
}

const DOWNLOAD_STATE_LABELS: Record<string, string> = {
  not_local: 'Belum lokal',
  downloading: 'Mengunduh',
  saved_local: 'Tersimpan lokal',
  interrupted: 'Terputus'
}

export function ActivityResultsView(): React.JSX.Element {
  const snap = useAppStore((s) => s.snap)
  const tab = useAppStore((s) => s.activityTab)
  const setTab = useAppStore((s) => s.setActivityTab)
  const navigate = useAppStore((s) => s.navigate)
  const setModal = useAppStore((s) => s.setModal)
  const showToast = useAppStore((s) => s.showToast)

  const [mediaFilterAlias, setMediaFilterAlias] = useState('')
  const [draftProfileId, setDraftProfileId] = useState(snap.profiles[0]?.id ?? '')
  const [draftId, setDraftId] = useState<string | undefined>(undefined)
  const [draftTitle, setDraftTitle] = useState('')
  const [draftContent, setDraftContent] = useState('')
  const [draftSaveState, setDraftSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (!draftProfileId && snap.profiles[0]) setDraftProfileId(snap.profiles[0].id)
  }, [snap.profiles, draftProfileId])

  // CT-02: Auto-save draf setelah berhenti mengetik 1 detik
  const scheduleDraftSave = (content: string, title: string): void => {
    if (!draftProfileId) return
    setDraftSaveState('saving')
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    saveTimerRef.current = setTimeout(() => {
      void window.akunMuse.drafts
        .save({
          id: draftId,
          profileId: draftProfileId,
          title: title || 'Draf tanpa judul',
          content,
          attachmentMediaIds: []
        })
        .then((saved) => {
          setDraftId(saved.id)
          setDraftSaveState('saved')
        })
        .catch(() => setDraftSaveState('error'))
    }, 1000)
  }

  const tabs = [
    { id: 'jobs' as const, label: 'Pekerjaan & Pemulihan', count: snap.jobs.filter((j) => ['sending', 'processing', 'needs_action', 'uncertain'].includes(j.status)).length },
    { id: 'results' as const, label: 'Hasil Lokal', count: snap.media.length },
    { id: 'drafts' as const, label: 'Draf & Konteks', count: snap.drafts.length },
    { id: 'notifications' as const, label: 'Notifikasi', count: snap.activities.filter((a) => a.isOpen).length }
  ]

  const filteredMedia = snap.media.filter((m) => {
    if (!mediaFilterAlias) return true
    const pAlias = m.profileId ? (snap.profiles.find((p) => p.id === m.profileId)?.alias ?? '') : (m.detachedFromAlias ?? '')
    return pAlias.toLowerCase().includes(mediaFilterAlias.toLowerCase()) || m.originalName.toLowerCase().includes(mediaFilterAlias.toLowerCase())
  })

  return (
    <div className="flex h-full flex-col overflow-y-auto px-5 py-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-[19px] font-bold tracking-tight">Aktivitas &amp; Hasil</h1>
          <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
            Pantau satu giliran video aktif, hasil unduhan lokal, draf DPAPI, dan notifikasi.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void window.akunMuse.workspace.openFolder('media')}
          className="flex h-8.5 items-center gap-1.5 rounded-full border px-3.5 text-[12px] font-semibold hover:bg-[var(--card-hover)]"
          style={{ borderColor: 'var(--border)' }}
        >
          <FolderOpen size={14} /> Buka folder hasil
        </button>
      </div>

      {/* Tabs */}
      <div className="mb-4 flex flex-wrap gap-1 rounded-full p-1" style={{ background: 'var(--surface-subtle)', width: 'fit-content' }}>
        {tabs.map((item) => {
          const active = tab === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className="flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-semibold"
              style={
                active
                  ? { background: 'var(--surface)', color: 'var(--accent)', boxShadow: 'var(--shadow-sm)' }
                  : { color: 'var(--text-muted)' }
              }
            >
              <span>{item.label}</span>
              <span className="tabular-nums opacity-75">({item.count})</span>
            </button>
          )
        })}
      </div>

      {/* TAB: JOBS */}
      {tab === 'jobs' && (
        <div className="space-y-2.5">
          {snap.jobs.length === 0 ? (
            <div className="rounded-2xl border border-dashed px-6 py-10 text-center text-[13px]" style={{ borderColor: 'var(--border-strong)', color: 'var(--text-muted)' }}>
              Belum ada pekerjaan video yang dicatat. Gunakan tombol <strong>Catat Video</strong> saat bekerja di Muse.
            </div>
          ) : (
            snap.jobs.map((job) => {
              const owner = snap.profiles.find((p) => p.id === job.profileId)
              const active = ['sending', 'processing', 'needs_action', 'uncertain'].includes(job.status)
              return (
                <div
                  key={job.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5"
                  style={{ background: 'var(--surface)', borderColor: active ? 'var(--accent)' : 'var(--border)' }}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Clapperboard size={15} style={{ color: 'var(--accent)' }} />
                      <span className="text-[13.5px] font-semibold">{job.title}</span>
                      <span className="rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ background: 'var(--surface-subtle)' }}>
                        {JOB_STATUS_LABELS[job.status] ?? job.status}
                      </span>
                      <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {owner?.alias ?? 'Profil terhapus'}
                      </span>
                      {job.duplicateWarning && (
                        <span className="rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ background: 'var(--warn-soft)', color: 'var(--warn)' }}>
                          Potensi Duplikasi
                        </span>
                      )}
                    </div>
                    <div className="mt-1 text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                      Unduhan: <strong>{DOWNLOAD_STATE_LABELS[job.downloadState] ?? job.downloadState}</strong>
                      {job.failureReason ? ` · ${job.failureReason}` : ''}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {owner && (
                      <button
                        type="button"
                        onClick={() => void navigate('muse', { profileId: owner.id })}
                        className="h-8 rounded-full border px-3 text-[11.5px] font-semibold hover:bg-[var(--card-hover)]"
                        style={{ borderColor: 'var(--border)' }}
                      >
                        Buka Muse
                      </button>
                    )}
                    {job.status === 'sending' && (
                      <>
                        <button
                          type="button"
                          onClick={() => void window.akunMuse.jobs.updateStatus(job.id, { status: 'processing' })}
                          className="h-8 rounded-full px-3 text-[11.5px] font-semibold"
                          style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                        >
                          Diterima Server
                        </button>
                        <button
                          type="button"
                          onClick={() => void window.akunMuse.jobs.updateStatus(job.id, { status: 'uncertain' })}
                          className="h-8 rounded-full px-3 text-[11.5px] font-semibold"
                          style={{ background: 'var(--warn-soft)', color: 'var(--warn)' }}
                        >
                          Tandai Ambigu
                        </button>
                      </>
                    )}
                    {(job.status === 'processing' || job.status === 'needs_action') && (
                      <>
                        <button
                          type="button"
                          onClick={() => void window.akunMuse.jobs.updateStatus(job.id, { status: 'completed' })}
                          className="h-8 rounded-full px-3 text-[11.5px] font-semibold"
                          style={{ background: 'var(--online-soft)', color: 'var(--online)' }}
                        >
                          Tandai Selesai
                        </button>
                        <button
                          type="button"
                          onClick={() => void window.akunMuse.jobs.updateStatus(job.id, { status: 'rejected_or_failed', failureReason: 'Gagal/ditolak resmi' })}
                          className="h-8 rounded-full px-3 text-[11.5px] font-semibold"
                          style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}
                        >
                          Gagal/Ditolak
                        </button>
                      </>
                    )}
                    {job.status === 'uncertain' && (
                      <button
                        type="button"
                        onClick={() => setModal({ type: 'ambiguous-job', jobId: job.id })}
                        className="h-8 rounded-full px-3 text-[11.5px] font-semibold text-white"
                        style={{ background: 'var(--warn)' }}
                      >
                        Keputusan VD-04
                      </button>
                    )}
                  </div>
                </div>
              )
            })
          )}
        </div>
      )}

      {/* TAB: RESULTS (MD-03) */}
      {tab === 'results' && (
        <div>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <input
              value={mediaFilterAlias}
              onChange={(e) => setMediaFilterAlias(e.target.value)}
              placeholder="Filter alias atau nama berkas…"
              className="input-field h-9 w-64 rounded-full border px-3.5 text-[12.5px] outline-none"
            />
            <button
              type="button"
              onClick={() =>
                void window.akunMuse.media.importFiles(snap.profiles[0]?.id ?? null).then((res) => {
                  if (res.imported.length > 0) showToast(`${res.imported.length} berkas diimpor ke koleksi lokal`, 'success')
                  if (res.skipped.length > 0) showToast(`${res.skipped.length} berkas dilewati: ${res.skipped[0].reason}`, 'error')
                })
              }
              className="btn-primary flex h-9 items-center gap-1.5 rounded-full px-4 text-[12px] font-semibold"
            >
              <FilePlus2 size={14} /> Impor Media Lokal
            </button>
          </div>
          {filteredMedia.length === 0 ? (
            <div className="rounded-2xl border border-dashed px-6 py-10 text-center text-[13px]" style={{ borderColor: 'var(--border-strong)', color: 'var(--text-muted)' }}>
              Belum ada hasil lokal tersimpan.
            </div>
          ) : (
            <div className="space-y-2">
              {filteredMedia.map((m) => {
                const owner = m.profileId
                  ? (snap.profiles.find((p) => p.id === m.profileId)?.alias ?? 'Profil')
                  : `Terlepas dari “${m.detachedFromAlias ?? 'profil lama'}”`
                return (
                  <div
                    key={m.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-[12px]"
                    style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
                  >
                    <div className="min-w-0">
                      <div className="font-semibold">{m.originalName}</div>
                      <div style={{ color: 'var(--text-muted)' }}>
                        {owner} · {(m.sizeBytes / 1024).toFixed(1)} KB
                        {m.existsOnDisk === false && (
                          <span className="ml-2 font-semibold" style={{ color: 'var(--danger)' }}>
                            File tidak ditemukan
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {m.existsOnDisk === false ? (
                        <button
                          type="button"
                          onClick={() => void window.akunMuse.media.relink(m.id)}
                          className="flex h-7.5 items-center gap-1 rounded-full px-3 text-[11px] font-semibold"
                          style={{ background: 'var(--warn-soft)', color: 'var(--warn)' }}
                        >
                          <Link2 size={12} /> Temukan Ulang
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void window.akunMuse.workspace.openFolder('file', m.relativePath)}
                          className="h-7.5 rounded-full border px-3 text-[11px] font-semibold hover:bg-[var(--card-hover)]"
                          style={{ borderColor: 'var(--border)' }}
                        >
                          Buka Folder
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          void window.akunMuse.media.copyPath(m.id).then((fullPath) => {
                            void navigator.clipboard.writeText(fullPath)
                            showToast('Lokasi berkas disalin', 'success')
                          })
                        }
                        className="flex h-7.5 items-center gap-1 rounded-full border px-2.5 text-[11px]"
                        style={{ borderColor: 'var(--border)' }}
                        title="Salin lokasi"
                      >
                        <Copy size={12} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const warnRef = (m.refCount ?? 0) > 0 ? ` Dipakai oleh ${m.refCount} draf.` : ''
                          if (window.confirm(`Hapus “${m.originalName}” dari koleksi lokal?${warnRef}`)) {
                            void window.akunMuse.media.delete(m.id)
                          }
                        }}
                        className="flex h-7.5 items-center justify-center rounded-full border px-2.5 hover:bg-[var(--danger-soft)]"
                        style={{ borderColor: 'var(--border)', color: 'var(--danger)' }}
                        title="Hapus dari koleksi lokal"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB: DRAFTS & CONTEXT (CT-01, CT-02) */}
      {tab === 'drafts' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border p-4" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
            <h2 className="mb-2 text-[14px] font-bold">Editor Draf Terlindungi (DPAPI)</h2>
            <p className="mb-3 text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
              Tersimpan otomatis setelah 1 detik berhenti mengetik. Draf tidak dikirim otomatis ke Muse.
            </p>
            <div className="space-y-2.5">
              <select
                value={draftProfileId}
                onChange={(e) => setDraftProfileId(e.target.value)}
                className="input-field h-9 w-full rounded-xl border px-3 text-[12.5px]"
              >
                {snap.profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.alias}
                  </option>
                ))}
              </select>
              <input
                value={draftTitle}
                onChange={(e) => {
                  setDraftTitle(e.target.value)
                  scheduleDraftSave(draftContent, e.target.value)
                }}
                placeholder="Judul draf"
                className="input-field h-9 w-full rounded-xl border px-3 text-[12.5px]"
              />
              <textarea
                rows={6}
                value={draftContent}
                onChange={(e) => {
                  setDraftContent(e.target.value)
                  scheduleDraftSave(e.target.value, draftTitle)
                }}
                placeholder="Tulis instruksi video Anda di sini…"
                className="input-field w-full rounded-xl border p-3 text-[12.5px]"
              />
              <div className="flex items-center justify-between text-[11.5px]">
                <span style={{ color: draftSaveState === 'error' ? 'var(--danger)' : 'var(--online)' }}>
                  {draftSaveState === 'saving'
                    ? 'Menyimpan…'
                    : draftSaveState === 'saved'
                      ? 'Tersimpan'
                      : draftSaveState === 'error'
                        ? 'Gagal menyimpan — salin manual!'
                        : ''}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={!draftProfileId}
                    onClick={() => setModal({ type: 'continue-context', sourceProfileId: draftProfileId })}
                    className="flex h-8 items-center gap-1 rounded-full px-3 text-[11.5px] font-semibold"
                    style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                  >
                    <Plus size={12} /> Lanjutkan Percakapan
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border p-4" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
            <h2 className="mb-2 text-[14px] font-bold">Draf Tersimpan ({snap.drafts.length})</h2>
            {snap.drafts.length === 0 ? (
              <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                Belum ada draf tersimpan.
              </p>
            ) : (
              <div className="space-y-2">
                {snap.drafts.map((d) => (
                  <div
                    key={d.id}
                    className="flex items-start justify-between gap-2 rounded-xl border p-3 text-[12px]"
                    style={{ background: 'var(--sidebar)', borderColor: 'var(--border)' }}
                  >
                    <div className="min-w-0">
                      <div className="font-semibold">{d.title}</div>
                      <div className="truncate" style={{ color: 'var(--text-muted)' }}>
                        {d.content.slice(0, 80)}
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setDraftId(d.id)
                          setDraftProfileId(d.profileId)
                          setDraftTitle(d.title)
                          setDraftContent(d.content)
                          setDraftSaveState('saved')
                        }}
                        className="rounded-full border px-2.5 py-1 text-[11px]"
                        style={{ borderColor: 'var(--border)' }}
                      >
                        Buka
                      </button>
                      <button
                        type="button"
                        onClick={() => void window.akunMuse.drafts.delete(d.id)}
                        className="rounded-full border px-2 py-1 text-[11px]"
                        style={{ borderColor: 'var(--border)', color: 'var(--danger)' }}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: NOTIFICATIONS (NT-01) */}
      {tab === 'notifications' && (
        <div>
          <div className="mb-3 flex justify-end">
            <button
              type="button"
              onClick={() => void window.akunMuse.activities.clearClosed()}
              className="rounded-full border px-3 py-1.5 text-[11.5px] font-semibold hover:bg-[var(--card-hover)]"
              style={{ borderColor: 'var(--border)' }}
            >
              Bersihkan yang sudah selesai
            </button>
          </div>
          {snap.activities.length === 0 ? (
            <div className="rounded-2xl border border-dashed px-6 py-10 text-center text-[13px]" style={{ borderColor: 'var(--border-strong)', color: 'var(--text-muted)' }}>
              Belum ada notifikasi aktivitas.
            </div>
          ) : (
            <div className="space-y-2">
              {snap.activities.map((ev) => (
                <div
                  key={ev.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-[12px]"
                  style={{
                    background: 'var(--surface)',
                    borderColor: ev.isOpen ? 'var(--card-active-border)' : 'var(--border)',
                    opacity: ev.isOpen ? 1 : 0.7
                  }}
                >
                  <div className="flex min-w-0 items-start gap-2.5">
                    <Bell size={14} className="mt-0.5 shrink-0" style={{ color: ev.isOpen ? 'var(--accent)' : 'var(--text-muted)' }} />
                    <div className="min-w-0">
                      <div className="font-semibold">{ev.title}</div>
                      <div style={{ color: 'var(--text-muted)' }}>{ev.detail}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {ev.actionTarget && ev.actionLabel && (
                      <button
                        type="button"
                        onClick={() => void navigate(ev.actionTarget!.screen, { profileId: ev.actionTarget!.profileId, tab: ev.actionTarget!.tab as 'jobs' | 'results' | 'drafts' | 'notifications' | undefined })}
                        className="rounded-full px-3 py-1 text-[11px] font-semibold"
                        style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                      >
                        {ev.actionLabel}
                      </button>
                    )}
                    {ev.isOpen && (
                      <button
                        type="button"
                        title="Tandai selesai"
                        onClick={() => void window.akunMuse.activities.markResolved(ev.id)}
                        className="flex h-7 w-7 items-center justify-center rounded-full border hover:bg-[var(--card-hover)]"
                        style={{ borderColor: 'var(--border)' }}
                      >
                        <Check size={13} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
