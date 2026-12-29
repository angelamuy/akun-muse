import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  FileCode2,
  FileText,
  FolderArchive,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  Music,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  Video,
  X
} from 'lucide-react'
import {
  APERTURES,
  ATMOSPHERE_TAGS,
  AUDIO_MODES,
  CAMERA_ANGLES,
  CAMERA_MOTIONS,
  CAMERA_RIGS,
  LENS_FOCALS,
  LIGHTING_PRESETS,
  MOTION_SPEEDS,
  REFERENCE_ROLES,
  SHOT_SIZES,
  type ReferenceRole
} from '../../../shared/cinema-catalog'
import { ASPECT_RATIOS, DURATIONS, formatRemainingMs } from '../../../shared/constants'
import {
  buildProductionKitManifest,
  computeAccountAvailability,
  pickBestAccountForProject
} from '../../../shared/workflow-compiler'
import {
  createBlankScene,
  instantiateTemplateScenes,
  SCENE_STAGES,
  SCENE_TRANSITIONS,
  WORKFLOW_TEMPLATES
} from '../../../shared/workflow-templates'
import type {
  SceneStage,
  WorkflowProject,
  WorkflowProjectPatch,
  WorkflowScene,
  WorkflowStep
} from '../../../shared/types'
import { useAppStore } from '../store/useAppStore'

const STEPS: ReadonlyArray<{ num: WorkflowStep; label: string; short: string }> = [
  { num: 1, label: 'Konsep & Template', short: 'Konsep' },
  { num: 2, label: 'Gaya Visual & Kamera', short: 'Visual' },
  { num: 3, label: 'Alur Adegan (0–100%)', short: 'Adegan' },
  { num: 4, label: 'Bahan & Rakit ZIP', short: 'Rakit ZIP' },
  { num: 5, label: 'Serahkan ke Muse', short: 'Kirim Muse' }
]

export function GuidedWorkflowView(): React.JSX.Element {
  const snap = useAppStore((s) => s.snap)
  const selectedProjectId = useAppStore((s) => s.selectedProjectId)
  const setSelectedProject = useAppStore((s) => s.setSelectedProject)
  const showToast = useAppStore((s) => s.showToast)
  const navigate = useAppStore((s) => s.navigate)

  const project = snap.projects.find((p) => p.id === selectedProjectId) ?? snap.projects[0] ?? null

  const [draft, setDraft] = useState<WorkflowProject | null>(project)
  const [activeSceneIdx, setActiveSceneIdx] = useState(0)
  const [newProjOpen, setNewProjOpen] = useState(false)
  const [newProjTitle, setNewProjTitle] = useState('')
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved')
  const [buildingZip, setBuildingZip] = useState(false)
  const [showBriefPreview, setShowBriefPreview] = useState(false)
  const [targetProfileId, setTargetProfileId] = useState('')
  const [copiedPrompt, setCopiedPrompt] = useState(false)
  const [copiedPath, setCopiedPath] = useState(false)
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (!project) {
      setDraft(null)
      return
    }
    setDraft(project)
    setActiveSceneIdx(0)
    const best = pickBestAccountForProject(snap.profiles, snap.runtime, project.assignedProfileId)
    setTargetProfileId(best?.id ?? snap.profiles[0]?.id ?? '')
  }, [project?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  // Sinkronkan referensi/paket bila berubah dari layar lain (Galeri / Dock)
  useEffect(() => {
    if (!project || !draft || project.id !== draft.id) return
    if (
      project.lastPackageId !== draft.lastPackageId ||
      project.references.length !== draft.references.length ||
      project.outputMediaId !== draft.outputMediaId
    ) {
      setDraft((prev) =>
        prev
          ? {
              ...prev,
              lastPackageId: project.lastPackageId,
              references: project.references,
              outputMediaId: project.outputMediaId,
              status: project.status
            }
          : prev
      )
    }
  }, [project?.lastPackageId, project?.references.length, project?.outputMediaId, project?.status]) // eslint-disable-line react-hooks/exhaustive-deps

  const manifest = useMemo(
    () => (draft ? buildProductionKitManifest(draft, snap.media) : null),
    [draft, snap.media]
  )

  const latestPkg = draft?.lastPackageId
    ? snap.packages.find((k) => k.id === draft.lastPackageId) ?? null
    : null

  const flushSave = async (proj: WorkflowProject, patch?: WorkflowProjectPatch): Promise<void> => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    const payload: WorkflowProjectPatch = patch ?? {
      title: proj.title,
      storySummary: proj.storySummary,
      templateId: proj.templateId,
      aspectRatio: proj.aspectRatio,
      audioMode: proj.audioMode,
      visualStyle: proj.visualStyle,
      scenes: proj.scenes,
      references: proj.references,
      customHandoffPrompt: proj.customHandoffPrompt,
      currentStep: proj.currentStep
    }
    await window.akunMuse.workflow.updateProject(proj.id, payload)
    setSaveState('saved')
  }

  const updateDraft = (patch: Partial<WorkflowProject>, immediate = false): void => {
    if (!draft) return
    const next = { ...draft, ...patch }
    setDraft(next)
    setSaveState('saving')
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    if (immediate) {
      void flushSave(next)
    } else {
      saveTimerRef.current = setTimeout(() => {
        void flushSave(next).catch(() => setSaveState('saved'))
      }, 320)
    }
  }

  const goStep = (step: WorkflowStep): void => {
    updateDraft({ currentStep: step }, true)
  }

  const applyTemplate = (tplId: string): void => {
    const tpl = WORKFLOW_TEMPLATES.find((t) => t.id === tplId)
    if (!tpl || !draft) return
    const nextScenes = instantiateTemplateScenes(tpl)
    setActiveSceneIdx(0)
    updateDraft(
      {
        templateId: tpl.id,
        aspectRatio: tpl.aspectRatio,
        audioMode: tpl.audioMode,
        storySummary: tpl.storySummary,
        visualStyle: { ...tpl.visualStyle, atmosphere: [...tpl.visualStyle.atmosphere] },
        scenes: nextScenes
      },
      true
    )
    showToast(`Template “${tpl.title}” diterapkan (${nextScenes.length} adegan lengkap).`, 'success')
  }

  const handleCreateProject = async (): Promise<void> => {
    const title = newProjTitle.trim() || `Proyek Video ${snap.projects.length + 1}`
    const created = await window.akunMuse.workflow.createProject({ title, templateId: WORKFLOW_TEMPLATES[0].id })
    setNewProjTitle('')
    setNewProjOpen(false)
    setSelectedProject(created.id)
    showToast(`Proyek “${created.title}” dibuat.`, 'success')
  }

  const handleBuildZip = async (): Promise<void> => {
    if (!draft) return
    setBuildingZip(true)
    try {
      await flushSave(draft)
      const res = await window.akunMuse.workflow.buildZipPackage(draft.id)
      if (res.ok && res.pkg) {
        setDraft((p) => (p ? { ...p, lastPackageId: res.pkg!.id, status: 'packaged' } : p))
        showToast(`Paket ZIP “${res.pkg.zipName}” siap (${(res.pkg.zipSizeBytes / 1024).toFixed(1)} KB)!`, 'success')
      } else {
        showToast(res.reason ?? 'Gagal merakit paket ZIP.', 'error')
      }
    } finally {
      setBuildingZip(false)
    }
  }

  const handleImportRef = async (): Promise<void> => {
    if (!draft) return
    const res = await window.akunMuse.media.importReferences(targetProfileId || null)
    if (res.imported.length > 0) {
      const added = res.imported.map((m) => ({
        mediaId: m.id,
        role: (m.mediaKind === 'video' ? 'extend_clip' : 'product') as ReferenceRole,
        note: '',
        applyToAllScenes: true
      }))
      updateDraft({ references: [...draft.references, ...added] }, true)
      showToast(`${res.imported.length} bahan referensi ditambahkan ke paket.`, 'success')
    }
    if (res.skipped.length > 0) {
      showToast(`${res.skipped.length} berkas dilewati: ${res.skipped[0].reason}`, 'error')
    }
  }

  const handleLaunchMuse = async (): Promise<void> => {
    if (!draft) return
    await flushSave(draft)
    const res = await window.akunMuse.workflow.launchPackageInMuse({
      projectId: draft.id,
      profileId: targetProfileId || null
    })
    if (!res.ok) {
      showToast(res.reason ?? 'Gagal membuka akun Muse.', 'error')
    }
  }

  if (!draft || !manifest) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-8 text-center">
        <Layers size={40} style={{ color: 'var(--accent)' }} />
        <h1 className="mt-3 text-[20px] font-bold">Mulai Alur Video Lengkap</h1>
        <p className="mt-1 max-w-md text-[13px]" style={{ color: 'var(--text-muted)' }}>
          Susun alur video dari 0% sampai 100% dalam 5 langkah mudah, rakit otomatis menjadi paket `.ZIP`, lalu serahkan ke akun Muse Anda.
        </p>
        <button type="button" onClick={() => void handleCreateProject()} className="btn-primary mt-5 rounded-full px-6 py-2.5 text-[13px] font-semibold">
          + Buat Proyek Pertama
        </button>
      </div>
    )
  }

  const step = draft.currentStep
  const scene = draft.scenes[Math.min(activeSceneIdx, draft.scenes.length - 1)] ?? draft.scenes[0]
  const totalSec = manifest.totalDurationSec
  const handoffPrompt = draft.customHandoffPrompt !== null ? draft.customHandoffPrompt : manifest.defaultHandoffPrompt

  const updateScene = (idx: number, patch: Partial<WorkflowScene>): void => {
    const nextScenes = draft.scenes.map((s, i) => (i === idx ? { ...s, ...patch } : s))
    updateDraft({ scenes: nextScenes })
  }

  const addScene = (stage: SceneStage = 'buildup'): void => {
    const next = [...draft.scenes, createBlankScene(draft.scenes.length, stage, 8)]
    setActiveSceneIdx(next.length - 1)
    updateDraft({ scenes: next }, true)
  }

  const removeScene = (idx: number): void => {
    if (draft.scenes.length <= 1) {
      showToast('Sisakan minimal 1 adegan.', 'info')
      return
    }
    const next = draft.scenes.filter((_, i) => i !== idx)
    setActiveSceneIdx(Math.max(0, Math.min(idx, next.length - 1)))
    updateDraft({ scenes: next }, true)
  }

  const outputVideo = draft.outputMediaId ? snap.media.find((m) => m.id === draft.outputMediaId) ?? null : null
  const nowUtc = Date.now()

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden">
      {/* Top Project Bar + 5-Step Progress Stepper */}
      <header className="shrink-0 border-b px-5 pt-3 pb-2.5" style={{ background: 'var(--sidebar)', borderColor: 'var(--border)' }}>
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            {newProjOpen ? (
              <div className="flex items-center gap-1.5">
                <input
                  autoFocus
                  value={newProjTitle}
                  onChange={(e) => setNewProjTitle(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && void handleCreateProject()}
                  placeholder="Judul proyek baru…"
                  className="input-field h-8 w-56 rounded-lg border px-2.5 text-[12.5px]"
                />
                <button type="button" onClick={() => void handleCreateProject()} className="btn-primary h-8 rounded-lg px-3 text-[12px] font-semibold">
                  Buat
                </button>
                <button type="button" onClick={() => setNewProjOpen(false)} className="h-8 rounded-lg border px-2 text-[12px]" style={{ borderColor: 'var(--border)' }}>
                  Batal
                </button>
              </div>
            ) : (
              <>
                <select
                  value={draft.id}
                  onChange={(e) => setSelectedProject(e.target.value)}
                  className="input-field h-8 max-w-[300px] rounded-lg border px-2.5 text-[12.5px] font-bold"
                >
                  {snap.projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setNewProjOpen(true)}
                  className="flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[11.5px] font-semibold hover:bg-[var(--card-hover)]"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <Plus size={13} /> Proyek Baru
                </button>
                <button
                  type="button"
                  title="Duplikasi Proyek"
                  onClick={() =>
                    void window.akunMuse.workflow.duplicateProject(draft.id).then((d) => {
                      setSelectedProject(d.id)
                      showToast('Proyek diduplikasi.', 'success')
                    })
                  }
                  className="flex h-8 w-8 items-center justify-center rounded-lg border hover:bg-[var(--card-hover)]"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <Copy size={13} />
                </button>
                {snap.projects.length > 1 && (
                  <button
                    type="button"
                    title="Hapus Proyek"
                    onClick={() => {
                      if (window.confirm(`Hapus proyek “${draft.title}”?`)) {
                        void window.akunMuse.workflow.deleteProject(draft.id)
                      }
                    }}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border hover:bg-[var(--danger-soft)]"
                    style={{ borderColor: 'var(--border)', color: 'var(--danger)' }}
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </>
            )}
          </div>

          <div className="flex items-center gap-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
            <span>
              {draft.scenes.length} adegan · {totalSec}d · {draft.aspectRatio}
            </span>
            <span className="inline-flex items-center gap-1 font-semibold" style={{ color: saveState === 'saving' ? 'var(--amber)' : 'var(--online)' }}>
              <Save size={11} /> {saveState === 'saving' ? 'Menyimpan…' : 'Tersimpan'}
            </span>
          </div>
        </div>

        {/* Stepper */}
        <nav aria-label="Tahap alur produksi" className="mx-auto mt-3 grid max-w-4xl grid-cols-5 gap-2">
          {STEPS.map((st) => {
            const active = step === st.num
            const done = step > st.num || (st.num === 4 && Boolean(latestPkg?.existsOnDisk))
            return (
              <button
                key={st.num}
                type="button"
                onClick={() => goStep(st.num)}
                className="flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left"
                style={{
                  background: active ? 'var(--card-active)' : 'var(--surface)',
                  borderColor: active ? 'var(--accent)' : done ? 'var(--online)' : 'var(--border)'
                }}
              >
                <span
                  className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10.5px] font-bold"
                  style={{
                    background: active ? 'var(--accent)' : done ? 'var(--online)' : 'var(--surface-subtle)',
                    color: active || done ? '#fff' : 'var(--text-muted)'
                  }}
                >
                  {done && !active ? <Check size={11} strokeWidth={2.8} /> : st.num}
                </span>
                <span className="truncate text-[11.5px] font-semibold" style={{ color: active ? 'var(--accent)' : 'var(--text)' }}>
                  {st.short}
                </span>
              </button>
            )
          })}
        </nav>
      </header>

      {/* Focused Single-Stage Body */}
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
        <div className="mx-auto max-w-4xl space-y-5 pb-4">
          {outputVideo && (
            <div className="studio-card overflow-hidden">
              <video src={outputVideo.vaultUrl} controls className="max-h-52 w-full bg-black object-contain" />
              <div className="flex items-center justify-between px-4 py-2 text-[12px]">
                <span className="font-semibold" style={{ color: 'var(--online)' }}>
                  Video Hasil Tersimpan: {outputVideo.originalName}
                </span>
                <button
                  type="button"
                  onClick={() => void window.akunMuse.workspace.revealFile(outputVideo.id)}
                  className="font-semibold hover:underline"
                  style={{ color: 'var(--accent)' }}
                >
                  Buka di Explorer
                </button>
              </div>
            </div>
          )}

          {/* ============ STEP 1: KONSEP & TEMPLATE ============ */}
          {step === 1 && (
            <>
              <div>
                <h1 className="text-[21px] font-bold tracking-tight">Langkah 1 · Konsep &amp; Template Cerita</h1>
                <p className="mt-1 text-[13px]" style={{ color: 'var(--text-muted)' }}>
                  Pilih kerangka alur video lengkap dari awal sampai akhir, lalu beri judul dan ringkasan cerita Anda.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {WORKFLOW_TEMPLATES.map((tpl) => {
                  const selected = draft.templateId === tpl.id
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => applyTemplate(tpl.id)}
                      className="flex flex-col rounded-2xl border p-3.5 text-left"
                      style={{
                        background: selected ? 'var(--card-active)' : 'var(--surface)',
                        borderColor: selected ? 'var(--accent)' : 'var(--border)'
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Sparkles size={15} style={{ color: selected ? 'var(--accent)' : 'var(--amber)' }} />
                        <span className="rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ background: 'var(--surface-subtle)', color: 'var(--text-muted)' }}>
                          {tpl.badge}
                        </span>
                      </div>
                      <div className="mt-2 text-[13.5px] font-bold">{tpl.title}</div>
                      <div className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {tpl.subtitle}
                      </div>
                    </button>
                  )
                })}
              </div>

              <div className="studio-card space-y-4 p-5">
                <div>
                  <label className="mb-1.5 block text-[11.5px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>
                    Judul Proyek Video
                  </label>
                  <input
                    value={draft.title}
                    onChange={(e) => updateDraft({ title: e.target.value })}
                    placeholder="mis. Iklan Parfum Aurora 30 Detik"
                    className="input-field h-10 w-full rounded-xl border px-3.5 text-[13.5px] font-semibold"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-[11.5px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>
                    Ringkasan Alur Video (0% → 100%)
                  </label>
                  <textarea
                    rows={3}
                    value={draft.storySummary}
                    onChange={(e) => updateDraft({ storySummary: e.target.value })}
                    placeholder="Ceritakan garis besar video dari adegan pembuka, tengah, klimaks, sampai penutup…"
                    className="input-field w-full rounded-xl border px-3.5 py-2.5 text-[13px]"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-6">
                  <div>
                    <div className="mb-1.5 text-[11px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>
                      Rasio Video
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {ASPECT_RATIOS.map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => updateDraft({ aspectRatio: r })}
                          className={`rounded-xl px-3 py-1.5 text-[12px] font-semibold tabular-nums ${draft.aspectRatio === r ? 'chip-active border' : 'chip'}`}
                        >
                          {r}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="mb-1.5 text-[11px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>
                      Gaya Audio Utama
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {AUDIO_MODES.map((am) => (
                        <button
                          key={am.id}
                          type="button"
                          onClick={() => updateDraft({ audioMode: am.id })}
                          className={`rounded-xl px-3 py-1.5 text-[12px] font-semibold ${draft.audioMode === am.id ? 'chip-active border' : 'chip'}`}
                        >
                          {am.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* ============ STEP 2: GAYA VISUAL & KAMERA ============ */}
          {step === 2 && (
            <>
              <div>
                <h1 className="text-[21px] font-bold tracking-tight">Langkah 2 · Gaya Visual &amp; Kamera Global</h1>
                <p className="mt-1 text-[13px]" style={{ color: 'var(--text-muted)' }}>
                  Aturan ini diterapkan seragam di seluruh adegan agar hasil video terasa satu produksi film utuh dan konsisten.
                </p>
              </div>

              <div className="studio-card space-y-3 p-5">
                <div className="flex items-center gap-1.5 text-[12.5px] font-bold">
                  <Camera size={15} style={{ color: 'var(--accent)' }} />
                  <span>Kamera Film / Digital &amp; Optik</span>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {CAMERA_RIGS.map((r) => {
                    const active = draft.visualStyle.cameraRig === r.id
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => updateDraft({ visualStyle: { ...draft.visualStyle, cameraRig: r.id } })}
                        className="rounded-xl border p-3 text-left"
                        style={{
                          background: active ? 'var(--card-active)' : 'var(--sidebar)',
                          borderColor: active ? 'var(--accent)' : 'var(--border)'
                        }}
                      >
                        <div className="text-[12.5px] font-bold" style={{ color: active ? 'var(--accent)' : 'var(--text)' }}>
                          {r.label}
                        </div>
                        <div className="mt-0.5 text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                          {r.badge}
                        </div>
                      </button>
                    )
                  })}
                </div>
                <div className="flex flex-wrap items-center gap-6 pt-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="mr-1 text-[11px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>Lensa</span>
                    {LENS_FOCALS.map((l) => (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => updateDraft({ visualStyle: { ...draft.visualStyle, lensFocal: l.id } })}
                        className={`rounded-lg px-2.5 py-1 text-[11.5px] font-semibold ${draft.visualStyle.lensFocal === l.id ? 'chip-active border' : 'chip'}`}
                      >
                        {l.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="mr-1 text-[11px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>Aperture</span>
                    {APERTURES.map((ap) => (
                      <button
                        key={ap.id}
                        type="button"
                        onClick={() => updateDraft({ visualStyle: { ...draft.visualStyle, aperture: ap.id } })}
                        className={`rounded-lg px-2.5 py-1 text-[11.5px] font-semibold ${draft.visualStyle.aperture === ap.id ? 'chip-active border' : 'chip'}`}
                      >
                        {ap.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="studio-card space-y-3 p-5">
                <div className="flex items-center gap-1.5 text-[12.5px] font-bold">
                  <Sun size={15} style={{ color: 'var(--amber)' }} />
                  <span>Pencahayaan &amp; Atmosfer</span>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {LIGHTING_PRESETS.map((l) => {
                    const active = draft.visualStyle.lighting === l.id
                    return (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => updateDraft({ visualStyle: { ...draft.visualStyle, lighting: l.id } })}
                        className="flex items-center gap-2 rounded-xl border p-2.5 text-left"
                        style={{
                          background: active ? 'var(--card-active)' : 'var(--sidebar)',
                          borderColor: active ? 'var(--accent)' : 'var(--border)'
                        }}
                      >
                        <span className="h-5 w-5 shrink-0 rounded-full border border-white/25" style={{ background: l.swatch }} />
                        <span className="truncate text-[11.5px] font-semibold">{l.label}</span>
                      </button>
                    )
                  })}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {ATMOSPHERE_TAGS.map((tag) => {
                    const on = draft.visualStyle.atmosphere.includes(tag.id)
                    return (
                      <button
                        key={tag.id}
                        type="button"
                        onClick={() => {
                          const next = on
                            ? draft.visualStyle.atmosphere.filter((x) => x !== tag.id)
                            : [...draft.visualStyle.atmosphere, tag.id]
                          updateDraft({ visualStyle: { ...draft.visualStyle, atmosphere: next } })
                        }}
                        className={`rounded-full px-3 py-1 text-[11.5px] font-semibold ${on ? 'chip-active border' : 'chip'}`}
                      >
                        {tag.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="studio-card grid grid-cols-1 gap-4 p-5 md:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-[11.5px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>
                    Aturan Konsistensi (Wajah, Produk, Warna)
                  </label>
                  <textarea
                    rows={3}
                    value={draft.visualStyle.consistencyRules}
                    onChange={(e) => updateDraft({ visualStyle: { ...draft.visualStyle, consistencyRules: e.target.value } })}
                    className="input-field w-full rounded-xl border p-3 text-[12.5px]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-[11.5px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>
                    Hal yang Dihindari (Negative Prompt)
                  </label>
                  <textarea
                    rows={3}
                    value={draft.visualStyle.negativeRules}
                    onChange={(e) => updateDraft({ visualStyle: { ...draft.visualStyle, negativeRules: e.target.value } })}
                    className="input-field w-full rounded-xl border p-3 text-[12.5px]"
                  />
                </div>
              </div>
            </>
          )}

          {/* ============ STEP 3: ALUR ADEGAN (0% -> 100%) ============ */}
          {step === 3 && scene && (
            <>
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h1 className="text-[21px] font-bold tracking-tight">Langkah 3 · Alur Adegan Lengkap (0% → 100%)</h1>
                  <p className="mt-1 text-[13px]" style={{ color: 'var(--text-muted)' }}>
                    Edit satu adegan dengan fokus agar mudah dipahami. Total durasi saat ini: <strong>{totalSec} detik</strong> ({draft.scenes.length} adegan).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => addScene('buildup')}
                  className="chip-active flex h-8.5 items-center gap-1 rounded-full border px-3.5 text-[12px] font-semibold"
                >
                  <Plus size={14} /> Tambah Adegan
                </button>
              </div>

              {/* Scene Tabs Bar */}
              <div className="flex flex-wrap gap-2">
                {draft.scenes.map((sc, idx) => {
                  const stMeta = SCENE_STAGES.find((x) => x.id === sc.stage)
                  const active = idx === activeSceneIdx
                  return (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => setActiveSceneIdx(idx)}
                      className="flex items-center gap-2 rounded-xl border px-3 py-2 text-left"
                      style={{
                        background: active ? 'var(--card-active)' : 'var(--surface)',
                        borderColor: active ? 'var(--accent)' : 'var(--border)'
                      }}
                    >
                      <span className="rounded-md px-1.5 py-0.5 text-[10px] font-bold tabular-nums" style={{ background: stMeta?.bg, color: stMeta?.color }}>
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <div className="min-w-0">
                        <div className="max-w-[140px] truncate text-[12px] font-semibold">{sc.title}</div>
                        <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          {sc.durationSec}d · {stMeta?.label}
                        </div>
                      </div>
                    </button>
                  )
                })}
              </div>

              {/* Focused Single-Scene Editor Card */}
              <div className="studio-card space-y-4 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3" style={{ borderColor: 'var(--border)' }}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[12px] font-bold uppercase" style={{ color: 'var(--accent)' }}>
                      Adegan {String(activeSceneIdx + 1).padStart(2, '0')}
                    </span>
                    <input
                      value={scene.title}
                      onChange={(e) => updateScene(activeSceneIdx, { title: e.target.value })}
                      className="input-field h-8.5 w-64 rounded-lg border px-2.5 text-[13px] font-bold"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => removeScene(activeSceneIdx)}
                    className="flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[11.5px] font-semibold hover:bg-[var(--danger-soft)]"
                    style={{ borderColor: 'var(--border)', color: 'var(--danger)' }}
                  >
                    <Trash2 size={13} /> Hapus
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>Babak Alur</label>
                    <select
                      value={scene.stage}
                      onChange={(e) => updateScene(activeSceneIdx, { stage: e.target.value as SceneStage })}
                      className="input-field h-9 w-full rounded-xl border px-2.5 text-[12px] font-semibold"
                    >
                      {SCENE_STAGES.map((s) => (
                        <option key={s.id} value={s.id}>{s.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>Durasi</label>
                    <div className="flex flex-wrap gap-1">
                      {DURATIONS.map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => updateScene(activeSceneIdx, { durationSec: d })}
                          className={`rounded-lg px-2 py-1.5 text-[11px] font-semibold tabular-nums ${scene.durationSec === d ? 'chip-active border' : 'chip'}`}
                        >
                          {d}d
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>Transisi Berikutnya</label>
                    <select
                      value={scene.transition}
                      onChange={(e) => updateScene(activeSceneIdx, { transition: e.target.value as WorkflowScene['transition'] })}
                      className="input-field h-9 w-full rounded-xl border px-2.5 text-[12px] font-semibold"
                    >
                      {SCENE_TRANSITIONS.map((tr) => (
                        <option key={tr.id} value={tr.id}>{tr.label}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>
                    Apa yang Terjadi di Adegan Ini (Subjek &amp; Aksi)
                  </label>
                  <textarea
                    rows={3}
                    value={scene.subjectAction}
                    onChange={(e) => updateScene(activeSceneIdx, { subjectAction: e.target.value })}
                    placeholder="Deskripsikan subjek dan gerakannya secara jelas…"
                    className="input-field w-full rounded-xl border p-3 text-[13px]"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>Latar / Lokasi</label>
                    <input
                      value={scene.setting}
                      onChange={(e) => updateScene(activeSceneIdx, { setting: e.target.value })}
                      className="input-field h-9 w-full rounded-xl border px-3 text-[12.5px]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>Audio / Dialog Adegan</label>
                    <input
                      value={scene.audioDetail}
                      onChange={(e) => updateScene(activeSceneIdx, { audioDetail: e.target.value })}
                      placeholder="SFX, suara latar, atau kalimat dialog…"
                      className="input-field h-9 w-full rounded-xl border px-3 text-[12.5px]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[11px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>Gerakan Kamera</label>
                    <select
                      value={scene.cameraMotionId}
                      onChange={(e) => updateScene(activeSceneIdx, { cameraMotionId: e.target.value })}
                      className="input-field h-9 w-full rounded-xl border px-2.5 text-[12px] font-semibold"
                    >
                      {CAMERA_MOTIONS.map((m) => (
                        <option key={m.id} value={m.id}>{m.label} — {m.shortDesc}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>Kecepatan</label>
                    <select
                      value={scene.motionSpeed}
                      onChange={(e) => updateScene(activeSceneIdx, { motionSpeed: e.target.value as WorkflowScene['motionSpeed'] })}
                      className="input-field h-9 w-full rounded-xl border px-2.5 text-[12px]"
                    >
                      {MOTION_SPEEDS.map((sp) => (
                        <option key={sp.id} value={sp.id}>{sp.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>Framing / Angle</label>
                    <div className="flex gap-1">
                      <select
                        value={scene.shotSize}
                        onChange={(e) => updateScene(activeSceneIdx, { shotSize: e.target.value as WorkflowScene['shotSize'] })}
                        className="input-field h-9 min-w-0 flex-1 rounded-xl border px-1.5 text-[11px]"
                      >
                        {SHOT_SIZES.map((sz) => (
                          <option key={sz.id} value={sz.id}>{sz.label}</option>
                        ))}
                      </select>
                      <select
                        value={scene.cameraAngle}
                        onChange={(e) => updateScene(activeSceneIdx, { cameraAngle: e.target.value as WorkflowScene['cameraAngle'] })}
                        className="input-field h-9 min-w-0 flex-1 rounded-xl border px-1.5 text-[11px]"
                      >
                        {CAMERA_ANGLES.map((ag) => (
                          <option key={ag.id} value={ag.id}>{ag.label}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* ============ STEP 4: BAHAN REFERENSI & RAKIT PAKET ZIP ============ */}
          {step === 4 && (
            <>
              <div>
                <h1 className="text-[21px] font-bold tracking-tight">Langkah 4 · Bahan Referensi &amp; Rakit Paket ZIP</h1>
                <p className="mt-1 text-[13px]" style={{ color: 'var(--text-muted)' }}>
                  Tambahkan gambar, klip video referensi, atau audio. Aplikasi otomatis mengemas semuanya ke dalam 1 folder rapi lalu mengompres menjadi file <strong>.ZIP</strong>.
                </p>
              </div>

              {/* References List */}
              <div className="studio-card space-y-3 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[13px] font-bold">Bahan Referensi ({draft.references.length})</div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void navigate('packages')}
                      className="rounded-full border px-3 py-1.5 text-[11.5px] font-semibold hover:bg-[var(--card-hover)]"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      Pilih dari Galeri
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleImportRef()}
                      className="btn-primary flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[12px] font-semibold"
                    >
                      <Upload size={13} /> + Impor Gambar / Video / Audio
                    </button>
                  </div>
                </div>

                {draft.references.length === 0 ? (
                  <div className="rounded-xl border border-dashed px-4 py-6 text-center text-[12.5px]" style={{ borderColor: 'var(--border-strong)', color: 'var(--text-muted)' }}>
                    Belum ada bahan referensi. Anda tetap bisa merakit paket ZIP murni dari teks/storyboard.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {draft.references.map((ref, idx) => {
                      const m = snap.media.find((x) => x.id === ref.mediaId)
                      const Icon = m?.mediaKind === 'video' ? Video : m?.mediaKind === 'audio' ? Music : ImageIcon
                      return (
                        <div
                          key={`${ref.mediaId}-${idx}`}
                          className="flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2.5 text-[12px]"
                          style={{ background: 'var(--sidebar)', borderColor: 'var(--border)' }}
                        >
                          <Icon size={15} style={{ color: 'var(--accent)' }} />
                          <span className="font-bold" style={{ color: 'var(--accent)' }}>
                            @Asset{String(idx + 1).padStart(2, '0')}
                          </span>
                          <span className="max-w-[180px] truncate font-medium">{m?.originalName ?? 'File hilang'}</span>
                          <select
                            value={ref.role}
                            onChange={(e) => {
                              const role = e.target.value as ReferenceRole
                              updateDraft({
                                references: draft.references.map((r, i) => (i === idx ? { ...r, role } : r))
                              })
                            }}
                            className="input-field h-7.5 rounded-lg border px-2 text-[11px]"
                          >
                            {REFERENCE_ROLES.map((r) => (
                              <option key={r.id} value={r.id}>{r.label}</option>
                            ))}
                          </select>
                          <input
                            value={ref.note}
                            onChange={(e) => {
                              updateDraft({
                                references: draft.references.map((r, i) => (i === idx ? { ...r, note: e.target.value } : r))
                              })
                            }}
                            placeholder="Catatan penggunaan (opsional)"
                            className="input-field h-7.5 min-w-[140px] flex-1 rounded-lg border px-2 text-[11.5px]"
                          />
                          <button
                            type="button"
                            onClick={() => updateDraft({ references: draft.references.filter((_, i) => i !== idx) }, true)}
                            className="rounded-lg p-1 hover:bg-[var(--danger-soft)]"
                            style={{ color: 'var(--danger)' }}
                          >
                            <X size={13} />
                          </button>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* Contents Preview + Build ZIP Button */}
              <div className="studio-card space-y-4 p-5">
                <div className="flex items-center justify-between">
                  <div className="text-[13px] font-bold">Isi Folder &amp; Arsip: <span className="font-mono text-[12px]" style={{ color: 'var(--accent)' }}>{manifest.zipFileName}</span></div>
                  <button
                    type="button"
                    onClick={() => setShowBriefPreview((v) => !v)}
                    className="text-[11.5px] font-semibold hover:underline"
                    style={{ color: 'var(--accent)' }}
                  >
                    {showBriefPreview ? 'Tutup Pratinjau' : 'Lihat Isi Instruksi Utama'}
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="flex items-center gap-2.5 rounded-xl border p-3 text-[12px]" style={{ background: 'var(--sidebar)', borderColor: 'var(--border)' }}>
                    <FileText size={16} style={{ color: 'var(--accent)' }} />
                    <div>
                      <div className="font-mono font-bold">00-INSTRUKSI-UTAMA-MUSE.md</div>
                      <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>Brief lengkap 0%–100% + aturan konsistensi</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 rounded-xl border p-3 text-[12px]" style={{ background: 'var(--sidebar)', borderColor: 'var(--border)' }}>
                    <FileCode2 size={16} style={{ color: 'var(--amber)' }} />
                    <div>
                      <div className="font-mono font-bold">01-STORYBOARD-TIMELINE.json</div>
                      <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>{draft.scenes.length} adegan ber-timecode ({totalSec}d)</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 rounded-xl border p-3 text-[12px]" style={{ background: 'var(--sidebar)', borderColor: 'var(--border)' }}>
                    <FileText size={16} style={{ color: 'var(--online)' }} />
                    <div>
                      <div className="font-mono font-bold">02-PROMPT-PER-ADEGAN.txt</div>
                      <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>Prompt siap salin tiap adegan</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 rounded-xl border p-3 text-[12px]" style={{ background: 'var(--sidebar)', borderColor: 'var(--border)' }}>
                    <FolderOpen size={16} style={{ color: 'var(--accent)' }} />
                    <div>
                      <div className="font-mono font-bold">assets/ ({manifest.assets.length} file)</div>
                      <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>Gambar, video, atau audio referensi</div>
                    </div>
                  </div>
                </div>

                {showBriefPreview && (
                  <pre
                    className="max-h-64 overflow-y-auto rounded-xl border p-3.5 font-mono text-[11px] leading-relaxed whitespace-pre-wrap"
                    style={{ background: 'var(--input-bg)', borderColor: 'var(--border)' }}
                  >
                    {manifest.masterBriefMd}
                  </pre>
                )}

                <button
                  type="button"
                  disabled={buildingZip}
                  onClick={() => void handleBuildZip()}
                  className="btn-primary flex h-11 w-full items-center justify-center gap-2 rounded-xl text-[13.5px] font-bold"
                >
                  <FolderArchive size={17} />
                  <span>{buildingZip ? 'Sedang Merakit Folder & Mengompres ZIP…' : 'Rakit Folder & Paket ZIP Sekarang'}</span>
                </button>

                {latestPkg && latestPkg.existsOnDisk && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4" style={{ background: 'var(--online-soft)', borderColor: 'var(--online)' }}>
                    <div className="flex items-center gap-2.5">
                      <CheckCircle2 size={20} style={{ color: 'var(--online)' }} />
                      <div>
                        <div className="text-[13px] font-bold" style={{ color: 'var(--online)' }}>
                          Paket ZIP Siap! {latestPkg.zipName}
                        </div>
                        <div className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                          {(latestPkg.zipSizeBytes / 1024).toFixed(1)} KB · {latestPkg.sceneCount} adegan · {latestPkg.assetCount} file referensi
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => void window.akunMuse.workflow.openPackageFolder(latestPkg.id)}
                        className="rounded-lg border px-3 py-1.5 text-[11.5px] font-semibold"
                        style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
                      >
                        Buka Folder
                      </button>
                      <button
                        type="button"
                        onClick={() => void window.akunMuse.workflow.revealPackageZip(latestPkg.id)}
                        className="rounded-lg border px-3 py-1.5 text-[11.5px] font-semibold"
                        style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
                      >
                        Tampilkan ZIP
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void window.akunMuse.workflow.exportZipCopy(latestPkg.id).then((r) => {
                            if (r.ok) showToast('Salinan ZIP berhasil disimpan.', 'success')
                          })
                        }
                        className="rounded-lg border px-3 py-1.5 text-[11.5px] font-semibold"
                        style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
                      >
                        Simpan Salinan
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}

          {/* ============ STEP 5: SERAHKAN KE MUSE ============ */}
          {step === 5 && (
            <>
              <div>
                <h1 className="text-[21px] font-bold tracking-tight">Langkah 5 · Serahkan Paket ZIP ke Muse</h1>
                <p className="mt-1 text-[13px]" style={{ color: 'var(--text-muted)' }}>
                  Pilih akun Muse yang siap, periksa pesan serah-terima, lalu lanjutkan ke halaman resmi Muse dengan Dock ZIP terbuka di samping.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
                <div className="studio-card space-y-3 p-5 lg:col-span-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[12.5px] font-bold">Pesan Instruksi untuk Muse</span>
                    {draft.customHandoffPrompt !== null && (
                      <button
                        type="button"
                        onClick={() => updateDraft({ customHandoffPrompt: null }, true)}
                        className="flex items-center gap-1 text-[11px] font-semibold hover:underline"
                        style={{ color: 'var(--accent)' }}
                      >
                        <RotateCcw size={11} /> Reset Default
                      </button>
                    )}
                  </div>
                  <textarea
                    rows={7}
                    value={handoffPrompt}
                    onChange={(e) => updateDraft({ customHandoffPrompt: e.target.value })}
                    className="input-field w-full rounded-xl border p-3 font-mono text-[11.5px] leading-relaxed"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      void window.akunMuse.workspace.copyText(handoffPrompt).then(() => {
                        setCopiedPrompt(true)
                        showToast('Pesan instruksi disalin.', 'success')
                        setTimeout(() => setCopiedPrompt(false), 1800)
                      })
                    }
                    className="flex h-8.5 items-center gap-1.5 rounded-xl border px-3.5 text-[12px] font-semibold hover:bg-[var(--card-hover)]"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    {copiedPrompt ? <Check size={13} style={{ color: 'var(--online)' }} /> : <Copy size={13} />}
                    <span>{copiedPrompt ? 'Disalin!' : 'Salin Pesan Instruksi'}</span>
                  </button>
                </div>

                <div className="studio-card flex flex-col gap-3 p-5 lg:col-span-2">
                  <div className="text-[12.5px] font-bold">Ringkasan Paket &amp; Akun</div>
                  <div className="rounded-xl border p-3 text-[12px]" style={{ background: 'var(--sidebar)', borderColor: 'var(--border)' }}>
                    <div className="font-bold" style={{ color: latestPkg?.existsOnDisk ? 'var(--online)' : 'var(--amber)' }}>
                      {latestPkg?.existsOnDisk ? latestPkg.zipName : 'Akan dirakit otomatis saat dikirim'}
                    </div>
                    <div className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {draft.scenes.length} adegan · {totalSec} detik · {manifest.assets.length} referensi
                    </div>
                    {latestPkg?.existsOnDisk && (
                      <button
                        type="button"
                        onClick={() =>
                          void window.akunMuse.workflow.copyPackageZipPath(latestPkg.id).then(() => {
                            setCopiedPath(true)
                            showToast('Path file ZIP disalin.', 'success')
                            setTimeout(() => setCopiedPath(false), 1800)
                          })
                        }
                        className="mt-2 flex items-center gap-1 text-[11px] font-semibold hover:underline"
                        style={{ color: 'var(--accent)' }}
                      >
                        {copiedPath ? <Check size={11} /> : <Copy size={11} />} Salin Path File ZIP
                      </button>
                    )}
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>
                      Pilih Akun Muse Tujuan
                    </label>
                    <select
                      value={targetProfileId}
                      onChange={(e) => setTargetProfileId(e.target.value)}
                      className="input-field h-9 w-full rounded-xl border px-3 text-[12.5px] font-semibold"
                    >
                      {snap.profiles.map((p) => {
                        const av = computeAccountAvailability(p, snap.runtime[p.id], nowUtc)
                        const tag =
                          av.state === 'ready'
                            ? 'Siap'
                            : av.state === 'rendering'
                              ? 'Render'
                              : av.state === 'cooldown'
                                ? `Cooldown ${formatRemainingMs(av.cooldownRemainingMs)}`
                                : 'Perlu Login'
                        return (
                          <option key={p.id} value={p.id}>
                            {p.alias} ({tag})
                          </option>
                        )
                      })}
                    </select>
                  </div>

                  <ol className="space-y-1 text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                    <li>1. Klik tombol di bawah — ZIP dipastikan siap &amp; instruksi disalin.</li>
                    <li>2. Di Muse, unggah file <strong>.ZIP</strong> (drag &amp; drop atau Ctrl+V path).</li>
                    <li>3. Tekan <strong>Ctrl+V</strong> di chat Muse lalu kirim.</li>
                  </ol>

                  <button
                    type="button"
                    disabled={snap.profiles.length === 0}
                    onClick={() => void handleLaunchMuse()}
                    className="btn-primary mt-auto flex h-11 w-full items-center justify-center gap-2 rounded-xl text-[13px] font-bold"
                  >
                    <span>Buka Muse &amp; Serahkan ZIP</span>
                    <ArrowRight size={15} />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Bottom Guided Navigation Footer */}
      <footer className="flex shrink-0 items-center justify-between border-t px-6 py-3" style={{ background: 'var(--sidebar)', borderColor: 'var(--border)' }}>
        <button
          type="button"
          disabled={step === 1}
          onClick={() => goStep((step - 1) as WorkflowStep)}
          className="flex h-9 items-center gap-1.5 rounded-full border px-4 text-[12.5px] font-semibold hover:bg-[var(--card-hover)] disabled:opacity-35"
          style={{ borderColor: 'var(--border)' }}
        >
          <ArrowLeft size={14} /> Sebelumnya
        </button>

        <span className="text-[11.5px] font-medium" style={{ color: 'var(--text-muted)' }}>
          Langkah {step} dari 5 · {STEPS[step - 1].label}
        </span>

        {step < 5 ? (
          <button
            type="button"
            onClick={() => goStep((step + 1) as WorkflowStep)}
            className="btn-primary flex h-9 items-center gap-1.5 rounded-full px-5 text-[12.5px] font-semibold"
          >
            <span>Lanjut: {STEPS[step].short}</span>
            <ArrowRight size={14} />
          </button>
        ) : (
          <button
            type="button"
            disabled={snap.profiles.length === 0}
            onClick={() => void handleLaunchMuse()}
            className="btn-primary flex h-9 items-center gap-1.5 rounded-full px-5 text-[12.5px] font-semibold"
          >
            <span>Buka Muse &amp; Serahkan ZIP</span>
            <ArrowRight size={14} />
          </button>
        )}
      </footer>
    </div>
  )
}
