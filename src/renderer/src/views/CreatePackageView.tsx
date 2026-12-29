import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  FileAudio,
  FileVideo,
  FolderArchive,
  Image as ImageIcon,
  Plus,
  Trash2,
  Upload,
  X
} from 'lucide-react'
import { pickBestAccountForProject } from '../../../shared/workflow-compiler'
import type { MediaItem, WorkflowProject } from '../../../shared/types'
import { useAppStore } from '../store/useAppStore'

function mediaIcon(kind: MediaItem['mediaKind']) {
  if (kind === 'video') return FileVideo
  if (kind === 'audio') return FileAudio
  return ImageIcon
}

/**
 * Studio Composer terpadu Akun Muse v3.3.0:
 * Toolbar atas -> Area kerja tengah bersih (tanpa kartu bertumpuk / nomor artifisial) -> Action bar bawah selalu terlihat.
 */
export function CreatePackageView(): React.JSX.Element {
  const snap = useAppStore((s) => s.snap)
  const selectedProjectId = useAppStore((s) => s.selectedProjectId)
  const setSelectedProject = useAppStore((s) => s.setSelectedProject)
  const showToast = useAppStore((s) => s.showToast)

  const project: WorkflowProject | null =
    snap.projects.find((p) => p.id === selectedProjectId) ?? snap.projects[0] ?? null

  const [titleDraft, setTitleDraft] = useState('')
  const [promptDraft, setPromptDraft] = useState('')
  const [saving, setSaving] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [isDraggingFiles, setIsDraggingFiles] = useState(false)
  const [targetProfileId, setTargetProfileId] = useState<string>('')
  const [autoSend, setAutoSend] = useState(false)
  const [busyLaunch, setBusyLaunch] = useState(false)

  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const loadedId = useRef<string | null>(null)

  useEffect(() => {
    if (!project) return
    if (loadedId.current !== project.id) {
      loadedId.current = project.id
      setTitleDraft(project.title)
      setPromptDraft(project.promptText)
      setSaving('idle')
    }
    if (!targetProfileId && snap.profiles.length > 0) {
      const best = pickBestAccountForProject(snap.profiles, snap.runtime, project.assignedProfileId)
      setTargetProfileId(best?.id ?? snap.profiles[0].id)
    }
  }, [project, snap.profiles, snap.runtime, targetProfileId])

  useEffect(() => {
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current)
    }
  }, [])

  const scheduleSave = (projectId: string, nextTitle: string, nextPrompt: string): void => {
    setSaving('saving')
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => {
      void window.akunMuse.workflow
        .updateProject(projectId, {
          title: nextTitle.trim() || 'Proyek Video',
          promptText: nextPrompt
        })
        .then(() => setSaving('saved'))
        .catch(() => setSaving('idle'))
    }, 350)
  }

  const flushSaveNow = async (): Promise<void> => {
    if (!project) return
    if (saveTimer.current) {
      clearTimeout(saveTimer.current)
      saveTimer.current = null
    }
    await window.akunMuse.workflow.updateProject(project.id, {
      title: titleDraft.trim() || 'Proyek Video',
      promptText: promptDraft
    })
    setSaving('saved')
  }

  const createNewProject = async (): Promise<void> => {
    const num = snap.projects.length + 1
    const created = await window.akunMuse.workflow.createProject({
      title: `Paket Video #${num}`,
      promptText: ''
    })
    loadedId.current = null
    setSelectedProject(created.id)
    showToast('Paket baru dibuat.', 'success')
  }

  const deleteCurrentProject = async (): Promise<void> => {
    if (!project) return
    await window.akunMuse.workflow.deleteProject(project.id)
    loadedId.current = null
    showToast(`“${project.title}” dihapus.`, 'info')
  }

  const attachImported = async (items: MediaItem[]): Promise<void> => {
    if (!project || items.length === 0) return
    const existingIds = new Set(project.references.map((r) => r.mediaId))
    const appended = items
      .filter((m) => !existingIds.has(m.id))
      .map((m) => ({ mediaId: m.id, note: '' }))
    if (appended.length === 0) return
    await window.akunMuse.workflow.updateProject(project.id, {
      references: [...project.references, ...appended]
    })
    showToast(`${appended.length} bahan referensi ditambahkan.`, 'success')
  }

  const browseReferences = async (): Promise<void> => {
    if (!project) return
    const res = await window.akunMuse.media.importReferences(targetProfileId || null)
    if (res.imported.length > 0) await attachImported(res.imported)
    if (res.skipped.length > 0) {
      showToast(`${res.skipped.length} file dilewati (${res.skipped[0].reason}).`, 'error')
    }
  }

  const handleFileDrop = async (e: React.DragEvent<HTMLDivElement>): Promise<void> => {
    e.preventDefault()
    e.stopPropagation()
    setIsDraggingFiles(false)
    if (!project) return
    const files = Array.from(e.dataTransfer.files ?? [])
    if (files.length === 0) return
    const res = await window.akunMuse.media.importDroppedFiles(files, targetProfileId || null)
    if (res.imported.length > 0) await attachImported(res.imported)
    if (res.skipped.length > 0) {
      showToast(`${res.skipped.length} file dilewati (${res.skipped[0].reason}).`, 'error')
    }
  }

  const updateRefNote = async (mediaId: string, note: string): Promise<void> => {
    if (!project) return
    const nextRefs = project.references.map((r) => (r.mediaId === mediaId ? { ...r, note } : r))
    await window.akunMuse.workflow.updateProject(project.id, { references: nextRefs })
  }

  const removeRef = async (mediaId: string): Promise<void> => {
    if (!project) return
    const nextRefs = project.references.filter((r) => r.mediaId !== mediaId)
    await window.akunMuse.workflow.updateProject(project.id, { references: nextRefs })
  }

  const buildAndLaunch = async (): Promise<void> => {
    if (!project) return
    setBusyLaunch(true)
    try {
      await flushSaveNow()
      const buildRes = await window.akunMuse.workflow.buildZipPackage(project.id)
      if (!buildRes.ok) {
        showToast(buildRes.reason ?? 'Gagal membuat file ZIP.', 'error')
        return
      }
      const launchRes = await window.akunMuse.workflow.launchPackageInMuse({
        projectId: project.id,
        profileId: targetProfileId || null,
        autoInject: true,
        autoSend
      })
      if (!launchRes.ok) {
        showToast(launchRes.reason ?? 'Gagal membuka akun Muse.', 'error')
      }
    } finally {
      setBusyLaunch(false)
    }
  }

  if (!project) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
        <FolderArchive size={30} style={{ color: 'var(--text-muted)' }} />
        <div className="space-y-1">
          <div className="text-[15px] font-semibold">Belum ada paket video</div>
          <p className="text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
            Buat paket baru untuk menyusun prompt dan melampirkan bahan referensi.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void createNewProject()}
          className="btn-primary mt-1 flex h-9 items-center gap-1.5 rounded-lg px-4 text-[12.5px] font-semibold"
        >
          <Plus size={15} /> Buat Paket Pertama
        </button>
      </div>
    )
  }

  const mediaById = new Map(snap.media.map((m) => [m.id, m]))

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      {/* Toolbar Atas */}
      <header
        className="flex h-12 shrink-0 items-center justify-between gap-3 border-b px-6"
        style={{ borderColor: 'var(--border)', background: 'var(--bg)' }}
      >
        <div className="flex min-w-0 items-center gap-2">
          <select
            aria-label="Pilih paket"
            value={project.id}
            onChange={(e) => setSelectedProject(e.target.value)}
            className="input-field h-8 max-w-[280px] rounded-lg border px-2.5 text-[12.5px] font-medium"
          >
            {snap.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void createNewProject()}
            className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-[12px] font-medium hover:bg-[var(--card-hover)]"
            style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
          >
            <Plus size={13} /> Paket Baru
          </button>
          <button
            type="button"
            aria-label="Hapus paket"
            title="Hapus paket"
            onClick={() => void deleteCurrentProject()}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border hover:bg-[var(--danger-soft)]"
            style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
          >
            <Trash2 size={13} />
          </button>
        </div>
        <span className="text-[11.5px] font-medium" style={{ color: 'var(--text-muted)' }}>
          {saving === 'saving' ? 'Menyimpan…' : saving === 'saved' ? 'Tersimpan' : ''}
        </span>
      </header>

      {/* Area Kerja Tengah (Scrollable) */}
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-6">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
          {/* Judul Paket */}
          <div>
            <label htmlFor="pkg-title" className="sr-only">
              Nama paket
            </label>
            <input
              id="pkg-title"
              type="text"
              value={titleDraft}
              placeholder="Nama paket video"
              onChange={(e) => {
                const v = e.target.value
                setTitleDraft(v)
                scheduleSave(project.id, v, promptDraft)
              }}
              className="w-full rounded-lg border border-transparent bg-transparent px-1 py-1 text-[18px] font-semibold tracking-[-0.02em] outline-none hover:border-[var(--border)] focus:border-[var(--border-strong)]"
              style={{ color: 'var(--text)' }}
            />
          </div>

          {/* Prompt Alur Video */}
          <section className="space-y-2">
            <label htmlFor="pkg-prompt" className="block text-[12.5px] font-semibold" style={{ color: 'var(--text)' }}>
              Prompt Alur Video
            </label>
            <textarea
              id="pkg-prompt"
              rows={7}
              value={promptDraft}
              placeholder="Tulis instruksi video lengkap dari awal (0%) hingga akhir (100%)..."
              onChange={(e) => {
                const v = e.target.value
                setPromptDraft(v)
                scheduleSave(project.id, titleDraft, v)
              }}
              className="input-field w-full resize-y rounded-lg border p-3.5 text-[13px] leading-relaxed"
            />
          </section>

          {/* Bahan Referensi */}
          <section className="space-y-3 border-t pt-6" style={{ borderColor: 'var(--border)' }}>
            <div className="flex items-center justify-between">
              <h2 className="text-[12.5px] font-semibold" style={{ color: 'var(--text)' }}>
                Bahan Referensi
              </h2>
              <span className="text-[11.5px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                {project.references.length} file
              </span>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault()
                setIsDraggingFiles(true)
              }}
              onDragLeave={() => setIsDraggingFiles(false)}
              onDrop={(e) => void handleFileDrop(e)}
              onClick={() => void browseReferences()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  void browseReferences()
                }
              }}
              className="flex cursor-pointer items-center justify-center gap-2.5 rounded-lg border border-dashed px-4 py-3.5 text-center"
              style={{
                borderColor: isDraggingFiles ? 'var(--accent)' : 'var(--border-strong)',
                background: isDraggingFiles ? 'var(--accent-soft)' : 'var(--input-bg)'
              }}
            >
              <Upload size={16} style={{ color: isDraggingFiles ? 'var(--accent)' : 'var(--text-muted)' }} />
              <span className="text-[12.5px] font-medium" style={{ color: 'var(--text)' }}>
                Seret gambar, video, atau audio ke sini, atau klik untuk memilih file
              </span>
            </div>

            {project.references.length > 0 && (
              <div
                className="divide-y overflow-hidden rounded-lg border"
                style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
              >
                {project.references.map((ref, idx) => {
                  const m = mediaById.get(ref.mediaId)
                  const Icon = mediaIcon(m?.mediaKind ?? 'other')
                  const tag = `@Bahan${String(idx + 1).padStart(2, '0')}`
                  return (
                    <div
                      key={ref.mediaId}
                      className="flex items-center gap-2.5 px-3 py-2"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      <Icon size={15} className="shrink-0" style={{ color: 'var(--text-muted)' }} />
                      <span
                        className="shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[10.5px] font-medium"
                        style={{ background: 'var(--surface-subtle)', color: 'var(--text-muted)' }}
                      >
                        {tag}
                      </span>
                      <span className="min-w-0 max-w-[190px] truncate text-[12.5px] font-medium" title={m?.originalName}>
                        {m?.originalName ?? 'File hilang'}
                      </span>
                      <input
                        type="text"
                        value={ref.note}
                        placeholder="Catatan (opsional)"
                        onChange={(e) => void updateRefNote(ref.mediaId, e.target.value)}
                        className="input-field h-7 min-w-0 flex-1 rounded-md border px-2 text-[11.5px]"
                      />
                      <button
                        type="button"
                        aria-label="Hapus referensi"
                        onClick={() => void removeRef(ref.mediaId)}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md hover:bg-[var(--danger-soft)]"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        <X size={14} />
                      </button>
                    </div>
                  )
                })}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Action Bar Bawah (Selalu Terlihat) */}
      <footer
        className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t px-6 py-3"
        style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="flex flex-wrap items-center gap-4">
          {snap.profiles.length > 0 && (
            <select
              aria-label="Pilih akun Muse tujuan"
              value={targetProfileId}
              onChange={(e) => setTargetProfileId(e.target.value)}
              className="input-field h-8.5 rounded-lg border px-2.5 text-[12.5px] font-medium"
            >
              {snap.profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  Akun: {p.alias}
                </option>
              ))}
            </select>
          )}
          <label className="flex cursor-pointer items-center gap-2 text-[12px]" style={{ color: 'var(--text-muted)' }}>
            <input
              type="checkbox"
              checked={autoSend}
              onChange={(e) => setAutoSend(e.target.checked)}
              className="h-3.5 w-3.5 rounded accent-[var(--accent)]"
            />
            <span>Langsung kirim otomatis</span>
          </label>
        </div>

        <button
          type="button"
          disabled={busyLaunch}
          onClick={() => void buildAndLaunch()}
          className="btn-primary flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg px-4 text-[12.5px] font-semibold"
        >
          <span>{busyLaunch ? 'Menyiapkan…' : 'Buat ZIP & Buka di Muse'}</span>
          <ArrowRight size={14} />
        </button>
      </footer>
    </div>
  )
}
