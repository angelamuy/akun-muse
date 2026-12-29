import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  FileAudio,
  FileVideo,
  FolderArchive,
  FolderOpen,
  GripVertical,
  Image as ImageIcon,
  Plus,
  Trash2,
  Upload,
  X
} from 'lucide-react'
import { QUICK_PROMPT_EXAMPLES, pickBestAccountForProject } from '../../../shared/workflow-compiler'
import type { MediaItem, WorkflowProject } from '../../../shared/types'
import { useAppStore } from '../store/useAppStore'

function mediaIcon(kind: MediaItem['mediaKind']) {
  if (kind === 'video') return FileVideo
  if (kind === 'audio') return FileAudio
  return ImageIcon
}

/**
 * Halaman utama ultra-simpel Akun Muse v3.2:
 * 1) Prompt alur video (0% → 100%)
 * 2) Bahan referensi multimodal (drag & drop / pilih file)
 * 3) Rakit `.ZIP` (bisa langsung diseret ke Muse) atau kirim otomatis ke akun `muse.ai`.
 */
export function CreatePackageView(): React.JSX.Element {
  const snap = useAppStore((s) => s.snap)
  const selectedProjectId = useAppStore((s) => s.selectedProjectId)
  const setSelectedProject = useAppStore((s) => s.setSelectedProject)
  const showToast = useAppStore((s) => s.showToast)

  const project: WorkflowProject | null =
    snap.projects.find((p) => p.id === selectedProjectId) ?? snap.projects[0] ?? null
  const pkg = project?.lastPackageId ? snap.packages.find((k) => k.id === project.lastPackageId) ?? null : null

  const [titleDraft, setTitleDraft] = useState('')
  const [promptDraft, setPromptDraft] = useState('')
  const [saving, setSaving] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [isDraggingFiles, setIsDraggingFiles] = useState(false)
  const [targetProfileId, setTargetProfileId] = useState<string>('')
  const [autoSend, setAutoSend] = useState(false)
  const [busyBuild, setBusyBuild] = useState(false)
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

  const buildZipOnly = async (): Promise<void> => {
    if (!project) return
    setBusyBuild(true)
    try {
      await flushSaveNow()
      const res = await window.akunMuse.workflow.buildZipPackage(project.id)
      if (res.ok && res.pkg) {
        showToast(`ZIP “${res.pkg.zipName}” siap diseret ke Muse!`, 'success')
      } else {
        showToast(res.reason ?? 'Gagal membuat file ZIP.', 'error')
      }
    } finally {
      setBusyBuild(false)
    }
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

  const applyExample = (exTitle: string, exPrompt: string): void => {
    if (!project) return
    setTitleDraft(exTitle)
    setPromptDraft(exPrompt)
    scheduleSave(project.id, exTitle, exPrompt)
  }

  if (!project) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
        <FolderArchive size={36} style={{ color: 'var(--accent)' }} />
        <div className="text-[15px] font-bold">Belum ada paket video</div>
        <button
          type="button"
          onClick={() => void createNewProject()}
          className="btn-primary flex h-9 items-center gap-1.5 rounded-full px-5 text-[12.5px] font-semibold"
        >
          <Plus size={15} /> Buat Paket Pertama
        </button>
      </div>
    )
  }

  const mediaById = new Map(snap.media.map((m) => [m.id, m]))

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
      <div className="mx-auto flex max-w-3xl flex-col gap-3">
        {/* Header Bar */}
        <header className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <select
              aria-label="Pilih paket"
              value={project.id}
              onChange={(e) => setSelectedProject(e.target.value)}
              className="input-field h-9 max-w-[320px] flex-1 rounded-xl border px-3 text-[13px] font-semibold"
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
              className="flex h-9 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-[12px] font-semibold hover:bg-[var(--card-hover)]"
              style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}
            >
              <Plus size={14} /> Baru
            </button>
            <button
              type="button"
              aria-label="Hapus paket"
              onClick={() => void deleteCurrentProject()}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border hover:bg-[var(--danger-soft)]"
              style={{ borderColor: 'var(--border)', color: 'var(--danger)' }}
            >
              <Trash2 size={14} />
            </button>
          </div>
          <span className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
            {saving === 'saving' ? 'Menyimpan…' : saving === 'saved' ? 'Tersimpan' : 'Siap'}
          </span>
        </header>

        {/* Card 1: Prompt Alur Video */}
        <section className="studio-card space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-[14px] font-bold">1. Prompt Alur Video</h1>
            <div className="flex flex-wrap items-center gap-1.5">
              {QUICK_PROMPT_EXAMPLES.map((ex) => (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => applyExample(ex.title, ex.prompt)}
                  className="chip rounded-full px-2.5 py-1 text-[11px] font-medium"
                >
                  {ex.label}
                </button>
              ))}
            </div>
          </div>

          <input
            type="text"
            value={titleDraft}
            placeholder="Nama paket (opsional)"
            onChange={(e) => {
              const v = e.target.value
              setTitleDraft(v)
              scheduleSave(project.id, v, promptDraft)
            }}
            className="input-field h-9 w-full rounded-xl border px-3 text-[13px] font-medium"
          />

          <textarea
            rows={5}
            value={promptDraft}
            placeholder="Tulis instruksi video lengkap dari awal (0%) hingga akhir (100%)..."
            onChange={(e) => {
              const v = e.target.value
              setPromptDraft(v)
              scheduleSave(project.id, titleDraft, v)
            }}
            className="input-field w-full resize-y rounded-xl border p-3 text-[13px] leading-relaxed"
          />
        </section>

        {/* Card 2: Bahan Referensi Multimodal */}
        <section className="studio-card space-y-3 p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[14px] font-bold">2. Bahan Referensi Multimodal</h2>
            <span className="text-[11px] font-medium tabular-nums" style={{ color: 'var(--text-muted)' }}>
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
            className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed px-4 py-4 text-center"
            style={{
              borderColor: isDraggingFiles ? 'var(--accent)' : 'var(--border-strong)',
              background: isDraggingFiles ? 'var(--accent-soft)' : 'var(--input-bg)'
            }}
          >
            <Upload size={20} style={{ color: isDraggingFiles ? 'var(--accent)' : 'var(--text-muted)' }} />
            <div className="text-[12.5px] font-semibold">
              Seret gambar, video, atau audio ke sini
            </div>
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              atau klik untuk memilih file dari komputer
            </div>
          </div>

          {project.references.length > 0 && (
            <div className="space-y-1.5">
              {project.references.map((ref, idx) => {
                const m = mediaById.get(ref.mediaId)
                const Icon = mediaIcon(m?.mediaKind ?? 'other')
                const tag = `@Bahan${String(idx + 1).padStart(2, '0')}`
                return (
                  <div
                    key={ref.mediaId}
                    className="flex items-center gap-2.5 rounded-xl border px-3 py-2"
                    style={{ background: 'var(--input-bg)', borderColor: 'var(--border)' }}
                  >
                    <Icon size={16} className="shrink-0" style={{ color: 'var(--accent)' }} />
                    <span
                      className="shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[10.5px] font-bold"
                      style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                    >
                      {tag}
                    </span>
                    <span className="min-w-0 max-w-[180px] truncate text-[12px] font-medium" title={m?.originalName}>
                      {m?.originalName ?? 'File hilang'}
                    </span>
                    <input
                      type="text"
                      value={ref.note}
                      placeholder="Catatan singkat (opsional)"
                      onChange={(e) => void updateRefNote(ref.mediaId, e.target.value)}
                      className="input-field h-7 min-w-0 flex-1 rounded-lg border px-2 text-[11.5px]"
                    />
                    <button
                      type="button"
                      aria-label="Hapus referensi"
                      onClick={() => void removeRef(ref.mediaId)}
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg hover:bg-[var(--danger-soft)]"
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

        {/* Card 3: Rakit .ZIP & Kirim ke Muse */}
        <section className="studio-card space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[14px] font-bold">3. Rakit .ZIP &amp; Kirim ke Muse</h2>
            {snap.profiles.length > 0 && (
              <select
                aria-label="Pilih akun Muse tujuan"
                value={targetProfileId}
                onChange={(e) => setTargetProfileId(e.target.value)}
                className="input-field h-8 rounded-lg border px-2.5 text-[12px] font-medium"
              >
                {snap.profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    Akun: {p.alias}
                  </option>
                ))}
              </select>
            )}
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-[12px]" style={{ color: 'var(--text-muted)' }}>
            <input
              type="checkbox"
              checked={autoSend}
              onChange={(e) => setAutoSend(e.target.checked)}
              className="h-3.5 w-3.5 rounded accent-[var(--accent)]"
            />
            <span>Langsung kirim otomatis di Muse setelah ZIP &amp; instruksi dimasukkan</span>
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busyLaunch || busyBuild}
              onClick={() => void buildAndLaunch()}
              className="btn-primary flex h-10 flex-1 items-center justify-center gap-2 rounded-xl px-4 text-[13px] font-semibold"
            >
              <span>{busyLaunch ? 'Menyiapkan & Membuka…' : 'Buat ZIP & Buka di Muse'}</span>
              <ArrowRight size={15} />
            </button>
            <button
              type="button"
              disabled={busyBuild || busyLaunch}
              onClick={() => void buildZipOnly()}
              className="flex h-10 items-center justify-center gap-1.5 rounded-xl border px-4 text-[12.5px] font-semibold hover:bg-[var(--card-hover)]"
              style={{ borderColor: 'var(--border-strong)', background: 'var(--surface-subtle)' }}
            >
              <FolderArchive size={15} />
              <span>{busyBuild ? 'Merakit…' : 'Buat ZIP Saja'}</span>
            </button>
          </div>

          {pkg && pkg.existsOnDisk && (
            <div
              draggable
              onDragStart={(e) => {
                e.preventDefault()
                window.akunMuse.workflow.startDragZip(pkg.id)
              }}
              title="Tarik kartu ZIP ini langsung ke Muse atau folder lain"
              className="flex cursor-grab items-center gap-3 rounded-xl border p-3 select-none active:cursor-grabbing"
              style={{ background: 'var(--online-soft)', borderColor: 'var(--online)' }}
            >
              <GripVertical size={18} className="shrink-0" style={{ color: 'var(--online)' }} />
              <FolderArchive size={20} className="shrink-0" style={{ color: 'var(--online)' }} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13px] font-bold" style={{ color: 'var(--online)' }}>
                  {pkg.zipName}
                </div>
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {(pkg.zipSizeBytes / 1024).toFixed(1)} KB · {pkg.assetCount} bahan · Seret langsung ke Muse atau folder
                </div>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  void window.akunMuse.workflow.revealPackageZip(pkg.id)
                }}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border hover:bg-[var(--card-hover)]"
                style={{ borderColor: 'var(--border)', background: 'var(--surface)', color: 'var(--text)' }}
                title="Buka di Explorer"
              >
                <FolderOpen size={14} />
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
