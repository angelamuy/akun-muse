import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Camera,
  Check,
  Clapperboard,
  Copy,
  Film,
  FolderPlus,
  Image as ImageIcon,
  Layers,
  Music,
  Plus,
  RotateCcw,
  Sparkles,
  Sun,
  Trash2,
  Video,
  Volume2,
  X
} from 'lucide-react'
import {
  APERTURES,
  ATMOSPHERE_TAGS,
  AUDIO_MODES,
  CAMERA_ANGLES,
  CAMERA_MOTIONS,
  CAMERA_RIGS,
  GENERATION_MODES,
  LENS_FOCALS,
  LIGHTING_PRESETS,
  MOTION_CATEGORIES,
  MOTION_SPEEDS,
  REFERENCE_ROLES,
  SHOT_SIZES,
  STARTER_TEMPLATES,
  type MotionCategory,
  type ReferenceRole,
  type ShotBeat,
  type ShotSpec
} from '../../../shared/cinema-catalog'
import { ASPECT_RATIOS, DURATIONS, formatRemainingMs } from '../../../shared/constants'
import {
  compileMusePrompt,
  computeAccountAvailability,
  pickBestAccountForShot
} from '../../../shared/cinema-compiler'
import type { ResolvedRefInput, ShotStatus } from '../../../shared/types'
import { useAppStore } from '../store/useAppStore'

const STATUS_BADGE: Record<ShotStatus, { label: string; color: string; bg: string }> = {
  draft: { label: 'Draf', color: 'var(--text-muted)', bg: 'var(--surface-subtle)' },
  in_muse: { label: 'Di Muse', color: 'var(--amber)', bg: 'var(--amber-soft)' },
  rendering: { label: 'Render', color: 'var(--accent)', bg: 'var(--accent-soft)' },
  done: { label: 'Selesai', color: 'var(--online)', bg: 'var(--online-soft)' }
}

export function CinemaStudioView(): React.JSX.Element {
  const snap = useAppStore((s) => s.snap)
  const selectedProjectId = useAppStore((s) => s.selectedProjectId)
  const selectedShotId = useAppStore((s) => s.selectedShotId)
  const setSelectedProject = useAppStore((s) => s.setSelectedProject)
  const setSelectedShot = useAppStore((s) => s.setSelectedShot)
  const showToast = useAppStore((s) => s.showToast)
  const navigate = useAppStore((s) => s.navigate)

  const projectShots = useMemo(
    () => snap.shots.filter((s) => s.projectId === selectedProjectId),
    [snap.shots, selectedProjectId]
  )
  const activeShot = projectShots.find((s) => s.id === selectedShotId) ?? projectShots[0] ?? null

  const [draftTitle, setDraftTitle] = useState('')
  const [draftSpec, setDraftSpec] = useState<ShotSpec | null>(null)
  const [customOverride, setCustomOverride] = useState<string | null>(null)
  const [motionCat, setMotionCat] = useState<'all' | MotionCategory>('all')
  const [tplOpen, setTplOpen] = useState(false)
  const [newProjectName, setNewProjectName] = useState('')
  const [creatingProject, setCreatingProject] = useState(false)
  const [targetProfileId, setTargetProfileId] = useState<string>('')
  const [copied, setCopied] = useState(false)
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved')
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (!activeShot) {
      setDraftSpec(null)
      setDraftTitle('')
      setCustomOverride(null)
      return
    }
    setDraftTitle(activeShot.title)
    setDraftSpec(activeShot.spec)
    setCustomOverride(activeShot.customPromptOverride)
    const best = pickBestAccountForShot(snap.profiles, snap.runtime, activeShot.assignedProfileId)
    setTargetProfileId(best?.id ?? snap.profiles[0]?.id ?? '')
  }, [activeShot?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-save spec changes smoothly with debounce
  const commitShotUpdate = (
    nextTitle: string,
    nextSpec: ShotSpec,
    nextOverride: string | null
  ): void => {
    if (!activeShot) return
    setSaveState('saving')
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    const shotId = activeShot.id
    saveTimerRef.current = setTimeout(() => {
      void window.akunMuse.studio
        .updateShot(shotId, {
          title: nextTitle.trim() || 'Shot Baru',
          spec: nextSpec,
          customPromptOverride: nextOverride
        })
        .then(() => setSaveState('saved'))
        .catch(() => setSaveState('saved'))
    }, 350)
  }

  const patchSpec = (patch: Partial<ShotSpec>): void => {
    if (!draftSpec) return
    const next = { ...draftSpec, ...patch }
    setDraftSpec(next)
    commitShotUpdate(draftTitle, next, customOverride)
  }

  const resolvedRefs = useMemo<ResolvedRefInput[]>(() => {
    if (!draftSpec) return []
    const out: ResolvedRefInput[] = []
    for (const r of draftSpec.references) {
      const m = snap.media.find((x) => x.id === r.mediaId)
      if (!m) continue
      out.push({
        mediaId: m.id,
        fileName: m.originalName,
        kind: m.mediaKind === 'video' ? 'video' : m.mediaKind === 'audio' ? 'audio' : 'image',
        role: r.role
      })
    }
    return out
  }, [draftSpec, snap.media])

  const compiled = useMemo(
    () => (draftSpec ? compileMusePrompt(draftSpec, resolvedRefs) : null),
    [draftSpec, resolvedRefs]
  )

  const displayPrompt = customOverride !== null ? customOverride : (compiled?.prompt ?? '')

  const outputVideo = activeShot?.outputMediaId
    ? snap.media.find((m) => m.id === activeShot.outputMediaId) ?? null
    : null

  const filteredMotions = useMemo(
    () => (motionCat === 'all' ? CAMERA_MOTIONS : CAMERA_MOTIONS.filter((m) => m.category === motionCat)),
    [motionCat]
  )

  const handleCreateProject = async (): Promise<void> => {
    const name = newProjectName.trim()
    if (!name) return
    const proj = await window.akunMuse.studio.createProject({ name })
    setNewProjectName('')
    setCreatingProject(false)
    setSelectedProject(proj.id)
    showToast(`Proyek “${proj.name}” dibuat.`, 'success')
  }

  const handleAddShot = async (tplIndex?: number): Promise<void> => {
    let projId = selectedProjectId
    if (!projId) {
      const created = await window.akunMuse.studio.createProject({ name: 'Proyek Baru' })
      projId = created.id
    }
    const tpl = tplIndex !== undefined ? STARTER_TEMPLATES[tplIndex] : undefined
    const num = String(projectShots.length + 1).padStart(2, '0')
    const shot = await window.akunMuse.studio.createShot({
      projectId: projId,
      title: tpl ? `Shot ${num} · ${tpl.title}` : `Shot ${num} · Adegan Baru`,
      spec: tpl?.spec
    })
    setTplOpen(false)
    setSelectedShot(shot.id)
  }

  const handleApplyTemplate = (idx: number): void => {
    const tpl = STARTER_TEMPLATES[idx]
    if (!tpl || !activeShot) return
    setDraftSpec(tpl.spec)
    setCustomOverride(null)
    commitShotUpdate(draftTitle, tpl.spec, null)
    setTplOpen(false)
    showToast(`Template “${tpl.title}” diterapkan.`, 'success')
  }

  const handleImportRefAndAttach = async (): Promise<void> => {
    if (!draftSpec) return
    const res = await window.akunMuse.media.importReferences(targetProfileId || null)
    if (res.imported.length > 0) {
      const added = res.imported.map((m) => ({
        mediaId: m.id,
        role: (m.mediaKind === 'video' ? 'extend_clip' : 'character') as ReferenceRole
      }))
      patchSpec({
        references: [...draftSpec.references, ...added],
        mode: draftSpec.mode === 'text_to_video' ? 'reference_to_video' : draftSpec.mode
      })
      showToast(`${res.imported.length} aset referensi ditambahkan.`, 'success')
    }
  }

  const handleCopyPrompt = async (): Promise<void> => {
    if (!displayPrompt.trim()) return
    await window.akunMuse.workspace.copyText(displayPrompt)
    setCopied(true)
    showToast('Prompt Muse Video 2 disalin ke clipboard.', 'success')
    setTimeout(() => setCopied(false), 1800)
  }

  const handleLaunchInMuse = async (): Promise<void> => {
    if (!activeShot || !draftSpec) return
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    await window.akunMuse.studio.updateShot(activeShot.id, {
      title: draftTitle.trim() || 'Shot Baru',
      spec: draftSpec,
      customPromptOverride: customOverride
    })
    const res = await window.akunMuse.studio.launchShotInMuse({
      shotId: activeShot.id,
      profileId: targetProfileId || null
    })
    if (!res.ok) {
      showToast(res.reason ?? 'Gagal membuka akun Muse.', 'error')
    }
  }

  const addBeat = (): void => {
    if (!draftSpec) return
    const lastEnd = draftSpec.beats.length > 0 ? draftSpec.beats[draftSpec.beats.length - 1].endSec : 0
    const nextEnd = Math.min(draftSpec.durationSec, Math.max(lastEnd + 5, 5))
    const beat: ShotBeat = {
      id: `beat-${Date.now()}`,
      startSec: lastEnd,
      endSec: nextEnd,
      text: ''
    }
    patchSpec({ multiBeatEnabled: true, beats: [...draftSpec.beats, beat] })
  }

  const updateBeat = (id: string, patch: Partial<ShotBeat>): void => {
    if (!draftSpec) return
    patchSpec({ beats: draftSpec.beats.map((b) => (b.id === id ? { ...b, ...patch } : b)) })
  }

  const removeBeat = (id: string): void => {
    if (!draftSpec) return
    patchSpec({ beats: draftSpec.beats.filter((b) => b.id !== id) })
  }

  const nowUtc = Date.now()
  const chosenProfile = snap.profiles.find((p) => p.id === targetProfileId) ?? null
  const chosenAvail = chosenProfile ? computeAccountAvailability(chosenProfile, snap.runtime[chosenProfile.id], nowUtc) : null

  return (
    <div className="flex h-full min-h-0 flex-1 overflow-hidden">
      {/* LEFT COLUMN: Projects & Storyboard Shots */}
      <section
        className="flex h-full w-[244px] shrink-0 flex-col border-r"
        style={{ background: 'var(--sidebar)', borderColor: 'var(--border)' }}
      >
        {/* Project selector */}
        <div className="border-b p-2.5" style={{ borderColor: 'var(--border)' }}>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[10px] font-bold tracking-wider uppercase" style={{ color: 'var(--text-muted)' }}>
              Proyek
            </span>
            <button
              type="button"
              onClick={() => setCreatingProject((v) => !v)}
              className="flex items-center gap-1 text-[10.5px] font-semibold hover:underline"
              style={{ color: 'var(--accent)' }}
            >
              <FolderPlus size={12} /> Baru
            </button>
          </div>
          {creatingProject ? (
            <div className="flex gap-1">
              <input
                autoFocus
                value={newProjectName}
                onChange={(e) => setNewProjectName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && void handleCreateProject()}
                placeholder="Nama proyek…"
                className="input-field h-8 min-w-0 flex-1 rounded-lg border px-2 text-[11.5px]"
              />
              <button type="button" onClick={() => void handleCreateProject()} className="btn-primary h-8 rounded-lg px-2.5 text-[11px] font-semibold">
                OK
              </button>
            </div>
          ) : (
            <select
              value={selectedProjectId ?? ''}
              onChange={(e) => setSelectedProject(e.target.value || null)}
              className="input-field h-8 w-full rounded-lg border px-2 text-[12px] font-semibold"
            >
              {snap.projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Starter Templates Popover */}
        <div className="relative border-b px-2.5 py-2" style={{ borderColor: 'var(--border)' }}>
          <button
            type="button"
            onClick={() => setTplOpen((v) => !v)}
            className="flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border text-[11.5px] font-semibold hover:bg-[var(--card-hover)]"
            style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--accent)' }}
          >
            <Sparkles size={13} />
            <span>Template Sinematik</span>
          </button>
          {tplOpen && (
            <div
              className="absolute right-2.5 left-2.5 z-30 mt-1 space-y-1 rounded-xl border p-1.5"
              style={{ background: 'var(--surface)', borderColor: 'var(--border)', boxShadow: 'var(--shadow)' }}
            >
              {STARTER_TEMPLATES.map((tpl, idx) => (
                <div key={tpl.id} className="rounded-lg p-1.5 hover:bg-[var(--card-hover)]">
                  <div className="text-[11.5px] font-semibold">{tpl.title}</div>
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    {tpl.subtitle}
                  </div>
                  <div className="mt-1 flex gap-1">
                    {activeShot && (
                      <button
                        type="button"
                        onClick={() => handleApplyTemplate(idx)}
                        className="rounded-md px-2 py-0.5 text-[10px] font-semibold"
                        style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                      >
                        Terapkan
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleAddShot(idx)}
                      className="rounded-md border px-2 py-0.5 text-[10px] font-semibold"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      + Shot Baru
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Storyboard Shot List */}
        <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-2.5">
          <div className="flex items-center justify-between px-0.5 text-[10px] font-bold tracking-wider uppercase" style={{ color: 'var(--text-muted)' }}>
            <span>Storyboard ({projectShots.length})</span>
            <button
              type="button"
              onClick={() => void handleAddShot()}
              className="flex items-center gap-0.5 font-semibold hover:underline"
              style={{ color: 'var(--accent)' }}
            >
              <Plus size={12} /> Shot
            </button>
          </div>
          {projectShots.map((s, idx) => {
            const active = s.id === activeShot?.id
            const badge = STATUS_BADGE[s.status]
            const owner = s.assignedProfileId ? snap.profiles.find((p) => p.id === s.assignedProfileId) : null
            return (
              <div
                key={s.id}
                onClick={() => setSelectedShot(s.id)}
                className="group cursor-pointer rounded-xl border p-2.5"
                style={{
                  background: active ? 'var(--card-active)' : 'var(--surface)',
                  borderColor: active ? 'var(--accent)' : 'var(--border)'
                }}
              >
                <div className="flex items-start justify-between gap-1.5">
                  <div className="min-w-0">
                    <div className="truncate text-[12px] font-semibold" title={s.title}>
                      {s.title}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1 text-[10px]">
                      <span className="rounded-full px-1.5 py-0.5 font-bold" style={{ background: badge.bg, color: badge.color }}>
                        {badge.label}
                      </span>
                      <span style={{ color: 'var(--text-muted)' }}>
                        {s.spec.aspectRatio} · {s.spec.durationSec}d
                      </span>
                    </div>
                    {owner && (
                      <div className="mt-1 truncate text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        Akun: {owner.alias}
                      </div>
                    )}
                  </div>
                  {s.outputMediaId && (
                    <Film size={13} className="shrink-0" style={{ color: 'var(--online)' }} />
                  )}
                </div>
                <div className="mt-1.5 flex items-center gap-1 opacity-75 group-hover:opacity-100">
                  <button
                    type="button"
                    disabled={idx === 0}
                    title="Naik"
                    onClick={(e) => {
                      e.stopPropagation()
                      void window.akunMuse.studio.reorderShot(s.id, 'up')
                    }}
                    className="rounded p-0.5 hover:bg-[var(--card-hover)] disabled:opacity-30"
                  >
                    <ArrowUp size={11} />
                  </button>
                  <button
                    type="button"
                    disabled={idx === projectShots.length - 1}
                    title="Turun"
                    onClick={(e) => {
                      e.stopPropagation()
                      void window.akunMuse.studio.reorderShot(s.id, 'down')
                    }}
                    className="rounded p-0.5 hover:bg-[var(--card-hover)] disabled:opacity-30"
                  >
                    <ArrowDown size={11} />
                  </button>
                  <button
                    type="button"
                    title="Duplikasi Shot"
                    onClick={(e) => {
                      e.stopPropagation()
                      void window.akunMuse.studio.duplicateShot(s.id)
                    }}
                    className="rounded p-0.5 hover:bg-[var(--card-hover)]"
                  >
                    <Copy size={11} />
                  </button>
                  <button
                    type="button"
                    title="Hapus Shot"
                    onClick={(e) => {
                      e.stopPropagation()
                      if (projectShots.length <= 1) {
                        showToast('Sisakan minimal 1 shot atau buat shot baru dulu.', 'info')
                        return
                      }
                      void window.akunMuse.studio.deleteShot(s.id)
                    }}
                    className="ml-auto rounded p-0.5 hover:bg-[var(--danger-soft)]"
                    style={{ color: 'var(--danger)' }}
                  >
                    <Trash2 size={11} />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* CENTER COLUMN: Visual Director Controls */}
      <section className="min-h-0 min-w-0 flex-1 overflow-y-auto px-5 py-4">
        {!activeShot || !draftSpec ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <Clapperboard size={36} style={{ color: 'var(--accent)' }} />
            <h1 className="mt-3 text-[18px] font-bold">Selamat Datang di Cinema Studio</h1>
            <p className="mt-1 max-w-md text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
              Susun adegan sinematik dengan preset kamera, lensa, dan pencahayaan ala Higgsfield — lalu jalankan langsung dengan akun muse.ai Anda.
            </p>
            <button type="button" onClick={() => void handleAddShot(0)} className="btn-primary mt-4 rounded-full px-5 py-2 text-[13px] font-semibold">
              + Buat Shot Pertama
            </button>
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-4 pb-8">
            {/* Shot Title & Save Status */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <input
                value={draftTitle}
                onChange={(e) => {
                  setDraftTitle(e.target.value)
                  commitShotUpdate(e.target.value, draftSpec, customOverride)
                }}
                className="min-w-[220px] flex-1 bg-transparent text-[19px] font-bold tracking-tight outline-none"
                style={{ color: 'var(--text)' }}
              />
              <span className="text-[11px] font-medium" style={{ color: saveState === 'saving' ? 'var(--amber)' : 'var(--online)' }}>
                {saveState === 'saving' ? 'Menyimpan…' : 'Tersimpan'}
              </span>
            </div>

            {/* Output Video Preview if linked */}
            {outputVideo && (
              <div className="studio-card overflow-hidden">
                <video
                  src={outputVideo.vaultUrl}
                  controls
                  className="max-h-60 w-full bg-black object-contain"
                />
                <div className="flex items-center justify-between px-3.5 py-2 text-[11.5px]">
                  <span className="truncate font-semibold" style={{ color: 'var(--online)' }}>
                    Hasil Video Tersimpan: {outputVideo.originalName}
                  </span>
                  <button
                    type="button"
                    onClick={() => void window.akunMuse.workspace.revealFile(outputVideo.id)}
                    className="font-semibold hover:underline"
                    style={{ color: 'var(--accent)' }}
                  >
                    Buka Explorer
                  </button>
                </div>
              </div>
            )}

            {/* Mode, Aspect Ratio & Duration */}
            <div className="studio-card space-y-3 p-3.5">
              <div className="flex flex-wrap gap-1.5">
                {GENERATION_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => patchSpec({ mode: m.id })}
                    className={`rounded-full px-3 py-1 text-[11.5px] font-semibold ${draftSpec.mode === m.id ? 'chip-active border' : 'chip'}`}
                    title={m.hint}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1">
                  <span className="mr-1 text-[10.5px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>Rasio</span>
                  {ASPECT_RATIOS.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => patchSpec({ aspectRatio: r })}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold tabular-nums ${draftSpec.aspectRatio === r ? 'chip-active border' : 'chip'}`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  <span className="mr-1 text-[10.5px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>Durasi</span>
                  {DURATIONS.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => patchSpec({ durationSec: d })}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold tabular-nums ${draftSpec.durationSec === d ? 'chip-active border' : 'chip'}`}
                    >
                      {d}d
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Subject, Action & Multi-Beat Timeline */}
            <div className="studio-card space-y-2.5 p-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-[12px] font-bold">
                  <Layers size={14} style={{ color: 'var(--accent)' }} />
                  <span>Subjek &amp; Aksi Adegan (Terpisah dari Kamera)</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!draftSpec.multiBeatEnabled && draftSpec.beats.length === 0) addBeat()
                    else patchSpec({ multiBeatEnabled: !draftSpec.multiBeatEnabled })
                  }}
                  className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${draftSpec.multiBeatEnabled ? 'chip-active border' : 'chip'}`}
                >
                  {draftSpec.multiBeatEnabled ? 'Multi-Beat Aktif' : '+ Timeline Multi-Beat'}
                </button>
              </div>
              <input
                value={draftSpec.subject}
                onChange={(e) => patchSpec({ subject: e.target.value })}
                placeholder="Subjek utama (mis. Botol parfum kaca amber minimalis / barista muda)"
                className="input-field h-9 w-full rounded-xl border px-3 text-[12.5px]"
              />
              <textarea
                rows={2}
                value={draftSpec.action}
                onChange={(e) => patchSpec({ action: e.target.value })}
                placeholder="Aksi fisik subjek (mis. Air memercik pelan melewati belakang botol saat cahaya menyapu label)"
                className="input-field w-full rounded-xl border px-3 py-2 text-[12.5px]"
              />
              <input
                value={draftSpec.setting}
                onChange={(e) => patchSpec({ setting: e.target.value })}
                placeholder="Latar & lokasi (mis. Meja travertine gelap dengan bokeh hangat)"
                className="input-field h-9 w-full rounded-xl border px-3 text-[12.5px]"
              />

              {draftSpec.multiBeatEnabled && (
                <div className="mt-2 space-y-1.5 rounded-xl border p-2.5" style={{ background: 'var(--sidebar)', borderColor: 'var(--border)' }}>
                  <div className="flex items-center justify-between text-[11px] font-semibold">
                    <span>Single-Take Choreography ({draftSpec.durationSec} detik)</span>
                    <button type="button" onClick={addBeat} className="text-[11px] font-bold hover:underline" style={{ color: 'var(--accent)' }}>
                      + Tambah Beat
                    </button>
                  </div>
                  {draftSpec.beats.map((b) => (
                    <div key={b.id} className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={0}
                        max={draftSpec.durationSec}
                        value={b.startSec}
                        onChange={(e) => updateBeat(b.id, { startSec: Number(e.target.value) })}
                        className="input-field h-8 w-14 rounded-lg border px-1.5 text-center text-[11px] tabular-nums"
                      />
                      <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>–</span>
                      <input
                        type="number"
                        min={0}
                        max={draftSpec.durationSec}
                        value={b.endSec}
                        onChange={(e) => updateBeat(b.id, { endSec: Number(e.target.value) })}
                        className="input-field h-8 w-14 rounded-lg border px-1.5 text-center text-[11px] tabular-nums"
                      />
                      <input
                        value={b.text}
                        onChange={(e) => updateBeat(b.id, { text: e.target.value })}
                        placeholder="Peristiwa pada rentang detik ini…"
                        className="input-field h-8 min-w-0 flex-1 rounded-lg border px-2 text-[11.5px]"
                      />
                      <button type="button" onClick={() => removeBeat(b.id)} className="rounded p-1 hover:bg-[var(--danger-soft)]" style={{ color: 'var(--danger)' }}>
                        <X size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Camera Motion Preset Grid (Higgsfield-style) */}
            <div className="studio-card space-y-2.5 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[12px] font-bold">
                  <Camera size={14} style={{ color: 'var(--accent)' }} />
                  <span>Gerakan Kamera (20 Preset Sinematik)</span>
                </div>
                <div className="flex items-center gap-1">
                  {MOTION_SPEEDS.map((sp) => (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => patchSpec({ motionSpeed: sp.id })}
                      className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${draftSpec.motionSpeed === sp.id ? 'chip-active border' : 'chip'}`}
                    >
                      {sp.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap gap-1">
                {MOTION_CATEGORIES.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setMotionCat(c.id)}
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${motionCat === c.id ? 'chip-active border' : 'chip'}`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {filteredMotions.map((m) => {
                  const active = draftSpec.cameraMotionId === m.id
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => patchSpec({ cameraMotionId: m.id })}
                      className="rounded-xl border p-2 text-left transition-colors"
                      style={{
                        background: active ? 'var(--card-active)' : 'var(--sidebar)',
                        borderColor: active ? 'var(--accent)' : 'var(--border)'
                      }}
                    >
                      <div className="truncate text-[11.5px] font-bold" style={{ color: active ? 'var(--accent)' : 'var(--text)' }}>
                        {m.label}
                      </div>
                      <div className="mt-0.5 line-clamp-1 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        {m.shortDesc}
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Framing, Angles & Virtual Cinema Rig */}
            <div className="studio-card grid grid-cols-1 gap-3 p-3.5 md:grid-cols-2">
              <div className="space-y-2">
                <div className="text-[11.5px] font-bold">Framing &amp; Higgsfield Angles</div>
                <div className="flex flex-wrap gap-1">
                  {SHOT_SIZES.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => patchSpec({ shotSize: s.id })}
                      className={`rounded-lg px-2 py-1 text-[10.5px] font-semibold ${draftSpec.shotSize === s.id ? 'chip-active border' : 'chip'}`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap gap-1 pt-1">
                  {CAMERA_ANGLES.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => patchSpec({ cameraAngle: a.id })}
                      className={`rounded-lg px-2 py-1 text-[10.5px] font-semibold ${draftSpec.cameraAngle === a.id ? 'chip-active border' : 'chip'}`}
                    >
                      {a.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-[11.5px] font-bold">Kamera, Lensa &amp; Aperture</div>
                <select
                  value={draftSpec.cameraRig}
                  onChange={(e) => patchSpec({ cameraRig: e.target.value as ShotSpec['cameraRig'] })}
                  className="input-field h-8.5 w-full rounded-xl border px-2.5 text-[12px] font-semibold"
                >
                  {CAMERA_RIGS.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label} — {r.badge}
                    </option>
                  ))}
                </select>
                <div className="flex flex-wrap gap-1">
                  {LENS_FOCALS.map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => patchSpec({ lensFocal: l.id })}
                      className={`rounded-lg px-2 py-1 text-[10.5px] font-semibold ${draftSpec.lensFocal === l.id ? 'chip-active border' : 'chip'}`}
                    >
                      {l.label}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap gap-1">
                  {APERTURES.map((ap) => (
                    <button
                      key={ap.id}
                      type="button"
                      onClick={() => patchSpec({ aperture: ap.id })}
                      className={`rounded-lg px-2.5 py-1 text-[10.5px] font-semibold ${draftSpec.aperture === ap.id ? 'chip-active border' : 'chip'}`}
                    >
                      {ap.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Lighting & Atmosphere */}
            <div className="studio-card space-y-2.5 p-3.5">
              <div className="flex items-center gap-1.5 text-[12px] font-bold">
                <Sun size={14} style={{ color: 'var(--amber)' }} />
                <span>Pencahayaan &amp; Atmosfer</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {LIGHTING_PRESETS.map((l) => {
                  const active = draftSpec.lighting === l.id
                  return (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => patchSpec({ lighting: l.id })}
                      className="flex items-center gap-2 rounded-xl border p-2 text-left"
                      style={{
                        background: active ? 'var(--card-active)' : 'var(--sidebar)',
                        borderColor: active ? 'var(--accent)' : 'var(--border)'
                      }}
                    >
                      <span className="h-5 w-5 shrink-0 rounded-full border border-white/20" style={{ background: l.swatch }} />
                      <span className="truncate text-[11px] font-semibold">{l.label}</span>
                    </button>
                  )
                })}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {ATMOSPHERE_TAGS.map((tag) => {
                  const on = draftSpec.atmosphere.includes(tag.id)
                  return (
                    <button
                      key={tag.id}
                      type="button"
                      onClick={() => {
                        const next = on
                          ? draftSpec.atmosphere.filter((x) => x !== tag.id)
                          : [...draftSpec.atmosphere, tag.id]
                        patchSpec({ atmosphere: next })
                      }}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${on ? 'chip-active border' : 'chip'}`}
                    >
                      {tag.label}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Audio Native */}
            <div className="studio-card space-y-2.5 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[12px] font-bold">
                  <Volume2 size={14} style={{ color: 'var(--accent)' }} />
                  <span>Audio Native Muse Video 2</span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {AUDIO_MODES.map((am) => (
                    <button
                      key={am.id}
                      type="button"
                      onClick={() => patchSpec({ audioMode: am.id })}
                      className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${draftSpec.audioMode === am.id ? 'chip-active border' : 'chip'}`}
                    >
                      {am.label}
                    </button>
                  ))}
                </div>
              </div>
              {draftSpec.audioMode !== 'muted' && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    value={draftSpec.ambienceSfx}
                    onChange={(e) => patchSpec({ ambienceSfx: e.target.value })}
                    placeholder="SFX / Ambience (mis. rintik hujan lembut di kaca)"
                    className="input-field h-8.5 rounded-xl border px-3 text-[12px]"
                  />
                  {draftSpec.audioMode === 'dialogue_scene' && (
                    <input
                      value={draftSpec.dialogueLine}
                      onChange={(e) => patchSpec({ dialogueLine: e.target.value })}
                      placeholder='Dialog yang diucapkan…'
                      className="input-field h-8.5 rounded-xl border px-3 text-[12px]"
                    />
                  )}
                  {draftSpec.audioMode === 'cinematic_score' && (
                    <input
                      value={draftSpec.musicMood}
                      onChange={(e) => patchSpec({ musicMood: e.target.value })}
                      placeholder="Suasana musik (mis. ambient synth dramatis)"
                      className="input-field h-8.5 rounded-xl border px-3 text-[12px]"
                    />
                  )}
                </div>
              )}
            </div>

            {/* Multimodal References (@Image1, @Video1, @Audio1) */}
            <div className="studio-card space-y-2.5 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[12px] font-bold">
                  <ImageIcon size={14} style={{ color: 'var(--accent)' }} />
                  <span>Referensi Multimodal (@Image1, @Video1, @Audio1)</span>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => void navigate('vault')}
                    className="rounded-full border px-2.5 py-1 text-[11px] font-semibold hover:bg-[var(--card-hover)]"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    Pilih dari Galeri
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleImportRefAndAttach()}
                    className="chip-active rounded-full border px-3 py-1 text-[11px] font-semibold"
                  >
                    + Impor File
                  </button>
                </div>
              </div>
              {draftSpec.references.length === 0 ? (
                <p className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                  Belum ada referensi terpasang. Tambahkan gambar karakter/produk, frame awal, atau klip lanjutan.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {draftSpec.references.map((ref, idx) => {
                    const m = snap.media.find((x) => x.id === ref.mediaId)
                    const binding = compiled?.refBindings[idx]
                    const Icon = m?.mediaKind === 'video' ? Video : m?.mediaKind === 'audio' ? Music : ImageIcon
                    return (
                      <div
                        key={`${ref.mediaId}-${idx}`}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-[11.5px]"
                        style={{ background: 'var(--sidebar)', borderColor: 'var(--border)' }}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <Icon size={14} style={{ color: 'var(--accent)' }} />
                          <span className="font-bold" style={{ color: 'var(--accent)' }}>{binding?.tag ?? '@Ref'}</span>
                          <span className="truncate font-medium">{m?.originalName ?? 'File hilang'}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <select
                            value={ref.role}
                            onChange={(e) => {
                              const role = e.target.value as ReferenceRole
                              patchSpec({
                                references: draftSpec.references.map((x, i) => (i === idx ? { ...x, role } : x))
                              })
                            }}
                            className="input-field h-7 rounded-lg border px-2 text-[11px]"
                          >
                            {REFERENCE_ROLES.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.label}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() =>
                              patchSpec({ references: draftSpec.references.filter((_, i) => i !== idx) })
                            }
                            className="rounded p-1 hover:bg-[var(--danger-soft)]"
                            style={{ color: 'var(--danger)' }}
                          >
                            <X size={12} />
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
              <input
                value={draftSpec.negativeNotes}
                onChange={(e) => patchSpec({ negativeNotes: e.target.value })}
                placeholder="Hindari (opsional, mis. watermark, teks acak, gerakan patah-patah)"
                className="input-field h-8.5 w-full rounded-xl border px-3 text-[12px]"
              />
            </div>
          </div>
        )}
      </section>

      {/* RIGHT COLUMN: Live Muse Prompt Monitor & Smart Account Launcher */}
      <aside
        className="flex h-full w-[308px] shrink-0 flex-col border-l p-3"
        style={{ background: 'var(--sidebar)', borderColor: 'var(--border)' }}
      >
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[11px] font-bold tracking-wider uppercase" style={{ color: 'var(--text-muted)' }}>
            Prompt Muse Video 2
          </span>
          {customOverride !== null && (
            <button
              type="button"
              onClick={() => {
                setCustomOverride(null)
                if (draftSpec) commitShotUpdate(draftTitle, draftSpec, null)
              }}
              className="flex items-center gap-1 text-[10.5px] font-semibold hover:underline"
              style={{ color: 'var(--accent)' }}
            >
              <RotateCcw size={11} /> Reset Otomatis
            </button>
          )}
        </div>

        <textarea
          value={displayPrompt}
          onChange={(e) => {
            setCustomOverride(e.target.value)
            if (draftSpec) commitShotUpdate(draftTitle, draftSpec, e.target.value)
          }}
          placeholder="Pilih preset di tengah untuk menyusun prompt sinematik otomatis…"
          className="input-field min-h-[240px] flex-1 resize-none rounded-xl border p-3 font-mono text-[11px] leading-relaxed outline-none"
        />

        <div className="mt-2 flex items-center justify-between text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
          <span className="tabular-nums">{displayPrompt.length} karakter</span>
          <span>{customOverride !== null ? 'Mode Edit Manual' : 'Auto-Compiled'}</span>
        </div>

        <button
          type="button"
          disabled={!displayPrompt.trim()}
          onClick={() => void handleCopyPrompt()}
          className="mt-2 flex h-8.5 w-full items-center justify-center gap-1.5 rounded-xl border text-[12px] font-semibold hover:bg-[var(--card-hover)]"
          style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          {copied ? <Check size={13} style={{ color: 'var(--online)' }} /> : <Copy size={13} />}
          <span>{copied ? 'Disalin ke Clipboard!' : 'Salin Prompt'}</span>
        </button>

        {/* Smart Account Launcher */}
        <div className="mt-3 rounded-2xl border p-3" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[10.5px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>
              Target Akun Muse
            </span>
            {chosenAvail && (
              <span
                className="rounded-full px-2 py-0.5 text-[9.5px] font-bold"
                style={{
                  background:
                    chosenAvail.state === 'ready'
                      ? 'var(--online-soft)'
                      : chosenAvail.state === 'cooldown'
                        ? 'var(--warn-soft)'
                        : chosenAvail.state === 'rendering'
                          ? 'var(--accent-soft)'
                          : 'var(--danger-soft)',
                  color:
                    chosenAvail.state === 'ready'
                      ? 'var(--online)'
                      : chosenAvail.state === 'cooldown'
                        ? 'var(--warn)'
                        : chosenAvail.state === 'rendering'
                          ? 'var(--accent)'
                          : 'var(--danger)'
                }}
              >
                {chosenAvail.state === 'ready'
                  ? 'Siap'
                  : chosenAvail.state === 'rendering'
                    ? 'Render'
                    : chosenAvail.state === 'cooldown'
                      ? `Cooldown ${formatRemainingMs(chosenAvail.cooldownRemainingMs)}`
                      : 'Perlu Login'}
              </span>
            )}
          </div>
          <select
            value={targetProfileId}
            onChange={(e) => setTargetProfileId(e.target.value)}
            className="input-field h-8.5 w-full rounded-xl border px-2.5 text-[12px] font-semibold"
          >
            {snap.profiles.length === 0 && <option value="">Belum ada akun Muse</option>}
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

          <button
            type="button"
            disabled={!activeShot || snap.profiles.length === 0}
            onClick={() => void handleLaunchInMuse()}
            className="btn-primary mt-2.5 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl text-[12.5px] font-bold"
          >
            <span>Buka &amp; Siapkan di Muse</span>
            <ArrowRight size={14} />
          </button>
          <p className="mt-2 text-center text-[10px] leading-snug" style={{ color: 'var(--text-muted)' }}>
            Jalur C aman: prompt otomatis disalin, Anda tekan <strong>Ctrl+V</strong> &amp; klik Generate sendiri di Muse.
          </p>
        </div>
      </aside>
    </div>
  )
}
