import { useMemo, useState } from 'react'
import {
  ArrowRight,
  Check,
  Clapperboard,
  Copy,
  FolderOpen,
  Image as ImageIcon,
  Music,
  Radio,
  Video
} from 'lucide-react'
import { ASSIST_DOCK_WIDTH } from '../../../shared/constants'
import { compileMusePrompt, pickBestAccountForShot } from '../../../shared/cinema-compiler'
import type { ResolvedRefInput, ShotStatus } from '../../../shared/types'
import { useAppStore } from '../store/useAppStore'

const STATUS_OPTS: ReadonlyArray<{ id: ShotStatus; label: string; color: string; bg: string }> = [
  { id: 'draft', label: 'Draf', color: 'var(--text-muted)', bg: 'var(--surface-subtle)' },
  { id: 'in_muse', label: 'Di Muse', color: 'var(--amber)', bg: 'var(--amber-soft)' },
  { id: 'rendering', label: 'Render', color: 'var(--accent)', bg: 'var(--accent-soft)' },
  { id: 'done', label: 'Selesai', color: 'var(--online)', bg: 'var(--online-soft)' }
]

/**
 * Panel samping ramping di kiri `#muse-viewport` (tidak pernah menimpa WebContentsView!).
 * Memudahkan workflow 1-klik: Salin Prompt → Ctrl+V di Muse → Salin Path Referensi → Tandai Render.
 */
export function StudioAssistDock(): React.JSX.Element {
  const snap = useAppStore((s) => s.snap)
  const selectedProjectId = useAppStore((s) => s.selectedProjectId)
  const selectedShotId = useAppStore((s) => s.selectedShotId)
  const selectedProfileId = useAppStore((s) => s.selectedProfileId)
  const setSelectedProject = useAppStore((s) => s.setSelectedProject)
  const setSelectedShot = useAppStore((s) => s.setSelectedShot)
  const navigate = useAppStore((s) => s.navigate)
  const showToast = useAppStore((s) => s.showToast)

  const [copiedPrompt, setCopiedPrompt] = useState(false)

  const projectShots = useMemo(
    () => snap.shots.filter((s) => s.projectId === selectedProjectId),
    [snap.shots, selectedProjectId]
  )
  const shot = projectShots.find((s) => s.id === selectedShotId) ?? projectShots[0] ?? null
  const activeProfile = snap.profiles.find((p) => p.id === selectedProfileId) ?? null
  const rt = selectedProfileId ? snap.runtime[selectedProfileId] : undefined

  const compiled = useMemo(() => {
    if (!shot) return null
    const resolved: ResolvedRefInput[] = []
    for (const r of shot.spec.references) {
      const m = snap.media.find((x) => x.id === r.mediaId)
      if (!m) continue
      resolved.push({
        mediaId: m.id,
        fileName: m.originalName,
        kind: m.mediaKind === 'video' ? 'video' : m.mediaKind === 'audio' ? 'audio' : 'image',
        role: r.role
      })
    }
    return compileMusePrompt(shot.spec, resolved)
  }, [shot, snap.media])

  const finalPrompt = shot
    ? shot.customPromptOverride?.trim()
      ? shot.customPromptOverride
      : (compiled?.prompt ?? shot.compiledPrompt)
    : ''

  const copyPrompt = async (): Promise<void> => {
    if (!finalPrompt) return
    await window.akunMuse.workspace.copyText(finalPrompt)
    setCopiedPrompt(true)
    showToast('Prompt disalin! Tekan Ctrl+V di kotak prompt Muse.', 'success')
    setTimeout(() => setCopiedPrompt(false), 1800)
  }

  const updateShotStatus = async (status: ShotStatus): Promise<void> => {
    if (!shot) return
    await window.akunMuse.studio.updateShot(shot.id, { status })
    if (activeProfile && status === 'rendering') {
      await window.akunMuse.view.setRendering(activeProfile.id, true, shot.id)
    } else if (activeProfile && status !== 'rendering' && rt?.activeShotId === shot.id) {
      await window.akunMuse.view.setRendering(activeProfile.id, false, status === 'done' ? null : shot.id)
    }
  }

  const switchNextReady = async (): Promise<void> => {
    const others = snap.profiles.filter((p) => p.id !== selectedProfileId)
    const nextAcc = pickBestAccountForShot(others, snap.runtime, null)
    if (!nextAcc) {
      showToast('Tidak ada akun Siap lain saat ini.', 'info')
      return
    }
    if (shot) {
      await window.akunMuse.studio.launchShotInMuse({ shotId: shot.id, profileId: nextAcc.id })
    } else {
      await navigate('muse', { profileId: nextAcc.id })
    }
  }

  return (
    <aside
      aria-label="Studio Assist Dock"
      className="flex h-full shrink-0 flex-col border-r"
      style={{
        width: ASSIST_DOCK_WIDTH,
        background: 'var(--sidebar)',
        borderColor: 'var(--border)'
      }}
    >
      {/* Header */}
      <div className="flex shrink-0 items-center justify-between border-b px-3 py-2.5" style={{ borderColor: 'var(--border)' }}>
        <div className="flex items-center gap-1.5">
          <Clapperboard size={14} style={{ color: 'var(--accent)' }} />
          <span className="text-[12px] font-bold">Dock Studio</span>
        </div>
        <button
          type="button"
          onClick={() => void navigate('studio')}
          className="text-[11px] font-semibold hover:underline"
          style={{ color: 'var(--accent)' }}
        >
          Edit Penuh
        </button>
      </div>

      {/* Project & Shot selector */}
      <div className="space-y-1.5 border-b px-3 py-2.5" style={{ borderColor: 'var(--border)' }}>
        <select
          value={selectedProjectId ?? ''}
          onChange={(e) => setSelectedProject(e.target.value || null)}
          className="input-field h-8 w-full rounded-lg border px-2 text-[11.5px] font-medium"
        >
          {snap.projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <select
          value={shot?.id ?? ''}
          onChange={(e) => {
            const nextId = e.target.value || null
            setSelectedShot(nextId)
            if (activeProfile) void window.akunMuse.view.setActiveShot(activeProfile.id, nextId)
          }}
          className="input-field h-8 w-full rounded-lg border px-2 text-[11.5px] font-semibold"
        >
          {projectShots.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title}
            </option>
          ))}
        </select>
      </div>

      {shot && compiled ? (
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 py-2.5">
          {/* Checklist pills */}
          <div className="mb-2 flex flex-wrap gap-1">
            {compiled.checklist.map((pill) => (
              <span
                key={pill}
                className="rounded-full border px-2 py-0.5 text-[10px] font-semibold"
                style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}
              >
                {pill}
              </span>
            ))}
          </div>

          {/* 1-Click Copy Prompt */}
          <button
            type="button"
            onClick={() => void copyPrompt()}
            className="btn-primary mb-2 flex h-9 w-full shrink-0 items-center justify-center gap-1.5 rounded-xl text-[12px] font-semibold"
          >
            {copiedPrompt ? <Check size={14} /> : <Copy size={14} />}
            <span>{copiedPrompt ? 'Disalin! Tekan Ctrl+V di Muse' : 'Salin Prompt (Ctrl+V di Muse)'}</span>
          </button>

          {/* Preview prompt */}
          <div
            className="mb-3 max-h-44 shrink-0 overflow-y-auto rounded-xl border p-2.5 font-mono text-[10.5px] leading-relaxed whitespace-pre-wrap"
            style={{ background: 'var(--input-bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
          >
            {finalPrompt}
          </div>

          {/* References Helper */}
          {compiled.refBindings.length > 0 && (
            <div className="mb-3">
              <div className="mb-1.5 text-[10px] font-bold tracking-wider uppercase" style={{ color: 'var(--text-muted)' }}>
                Unggah Referensi ke Muse
              </div>
              <div className="space-y-1.5">
                {compiled.refBindings.map((b) => {
                  const Icon = b.kind === 'video' ? Video : b.kind === 'audio' ? Music : ImageIcon
                  return (
                    <div
                      key={`${b.tag}-${b.mediaId}`}
                      className="flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2"
                      style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <Icon size={13} className="shrink-0" style={{ color: 'var(--accent)' }} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1 text-[11px] font-bold">
                            <span style={{ color: 'var(--accent)' }}>{b.tag}</span>
                            <span className="truncate font-medium" style={{ color: 'var(--text)' }}>
                              {b.fileName}
                            </span>
                          </div>
                          <div className="text-[9.5px]" style={{ color: 'var(--text-muted)' }}>
                            {b.roleLabel}
                          </div>
                        </div>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        <button
                          type="button"
                          title="Salin path file"
                          onClick={() =>
                            void window.akunMuse.media.copyPath(b.mediaId).then(() => {
                              showToast(`Path ${b.tag} disalin`, 'success')
                            })
                          }
                          className="flex h-6 w-6 items-center justify-center rounded-lg border hover:bg-[var(--card-hover)]"
                          style={{ borderColor: 'var(--border)' }}
                        >
                          <Copy size={11} />
                        </button>
                        <button
                          type="button"
                          title="Buka di Explorer"
                          onClick={() => void window.akunMuse.workspace.revealFile(b.mediaId)}
                          className="flex h-6 w-6 items-center justify-center rounded-lg border hover:bg-[var(--card-hover)]"
                          style={{ borderColor: 'var(--border)' }}
                        >
                          <FolderOpen size={11} />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* Shot status pills */}
          <div className="mb-3">
            <div className="mb-1.5 text-[10px] font-bold tracking-wider uppercase" style={{ color: 'var(--text-muted)' }}>
              Status Shot
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {STATUS_OPTS.map((opt) => {
                const isCur = shot.status === opt.id
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => void updateShotStatus(opt.id)}
                    className="flex h-7.5 items-center justify-center gap-1 rounded-lg border text-[11px] font-semibold"
                    style={
                      isCur
                        ? { background: opt.bg, borderColor: opt.color, color: opt.color }
                        : { background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text-muted)' }
                    }
                  >
                    {opt.id === 'rendering' && isCur && <Radio size={11} className="animate-pulse-dot" />}
                    <span>{opt.label}</span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="mt-auto space-y-1.5 border-t pt-2.5" style={{ borderColor: 'var(--border)' }}>
            <button
              type="button"
              onClick={() => void switchNextReady()}
              className="flex h-8 w-full items-center justify-center gap-1.5 rounded-xl border text-[11.5px] font-semibold hover:bg-[var(--card-hover)]"
              style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
            >
              <span>Pindah ke Akun Siap</span>
              <ArrowRight size={13} />
            </button>
            <p className="text-center text-[10px] leading-snug" style={{ color: 'var(--text-muted)' }}>
              Unduh video dari Muse akan otomatis tersimpan ke Galeri &amp; tertaut ke shot ini.
            </p>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center px-4 text-center text-[12px]" style={{ color: 'var(--text-muted)' }}>
          <p>Belum ada shot di proyek ini.</p>
          <button
            type="button"
            onClick={() => void navigate('studio')}
            className="btn-primary mt-3 rounded-full px-4 py-1.5 text-[12px] font-semibold"
          >
            Buka Cinema Studio
          </button>
        </div>
      )}
    </aside>
  )
}
