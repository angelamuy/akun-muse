import { useMemo, useState } from 'react'
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  FolderArchive,
  FolderOpen,
  Radio,
  RefreshCw
} from 'lucide-react'
import { ASSIST_DOCK_WIDTH } from '../../../shared/constants'
import { buildProductionKitManifest, pickBestAccountForProject } from '../../../shared/workflow-compiler'
import { useAppStore } from '../store/useAppStore'

/**
 * Dock Serah-Terima ZIP yang super simpel di kiri layar `muse.ai` (tidak menimpa WebContentsView!).
 * 3 langkah jelas: (1) Unggah ZIP → (2) Tempel Instruksi → (3) Tandai Dikerjakan / Selesai.
 */
export function StudioAssistDock(): React.JSX.Element {
  const snap = useAppStore((s) => s.snap)
  const selectedProjectId = useAppStore((s) => s.selectedProjectId)
  const selectedProfileId = useAppStore((s) => s.selectedProfileId)
  const setSelectedProject = useAppStore((s) => s.setSelectedProject)
  const navigate = useAppStore((s) => s.navigate)
  const showToast = useAppStore((s) => s.showToast)

  const [copiedPath, setCopiedPath] = useState(false)
  const [copiedPrompt, setCopiedPrompt] = useState(false)
  const [building, setBuilding] = useState(false)

  const project = snap.projects.find((p) => p.id === selectedProjectId) ?? snap.projects[0] ?? null
  const pkg = project?.lastPackageId ? snap.packages.find((k) => k.id === project.lastPackageId) ?? null : null
  const activeProfile = snap.profiles.find((p) => p.id === selectedProfileId) ?? null
  const rt = selectedProfileId ? snap.runtime[selectedProfileId] : undefined

  const manifest = useMemo(
    () => (project ? buildProductionKitManifest(project, snap.media) : null),
    [project, snap.media]
  )
  const handoffPrompt = project?.customHandoffPrompt?.trim() || manifest?.defaultHandoffPrompt || ''

  const rebuildZip = async (): Promise<void> => {
    if (!project) return
    setBuilding(true)
    try {
      const res = await window.akunMuse.workflow.buildZipPackage(project.id)
      if (res.ok && res.pkg) {
        showToast(`Paket ZIP “${res.pkg.zipName}” dirakit ulang.`, 'success')
      } else {
        showToast(res.reason ?? 'Gagal merakit ZIP.', 'error')
      }
    } finally {
      setBuilding(false)
    }
  }

  const copyZipPath = async (): Promise<void> => {
    if (!pkg) return
    await window.akunMuse.workflow.copyPackageZipPath(pkg.id)
    setCopiedPath(true)
    showToast('Path file ZIP disalin! Tekan Ctrl+V saat dialog unggah terbuka.', 'success')
    setTimeout(() => setCopiedPath(false), 1800)
  }

  const copyPrompt = async (): Promise<void> => {
    if (!handoffPrompt) return
    await window.akunMuse.workspace.copyText(handoffPrompt)
    setCopiedPrompt(true)
    showToast('Instruksi disalin! Tekan Ctrl+V di kotak chat Muse.', 'success')
    setTimeout(() => setCopiedPrompt(false), 1800)
  }

  const toggleRendering = async (): Promise<void> => {
    if (!activeProfile || !project) return
    const next = !(rt?.isRendering ?? false)
    await window.akunMuse.view.setRendering(activeProfile.id, next, next ? project.id : null)
    showToast(next ? 'Akun dijaga tetap hidup selama Muse mengerjakan ZIP.' : 'Status render dimatikan.', 'info')
  }

  const markDone = async (): Promise<void> => {
    if (!project) return
    await window.akunMuse.workflow.updateProject(project.id, { status: 'done' })
    if (activeProfile) await window.akunMuse.view.setRendering(activeProfile.id, false, null)
    showToast(`Proyek “${project.title}” ditandai selesai!`, 'success')
  }

  const switchNextReady = async (): Promise<void> => {
    const others = snap.profiles.filter((p) => p.id !== selectedProfileId)
    const nextAcc = pickBestAccountForProject(others, snap.runtime, null)
    if (!nextAcc) {
      showToast('Tidak ada akun Siap lain saat ini.', 'info')
      return
    }
    if (project) {
      await window.akunMuse.workflow.launchPackageInMuse({ projectId: project.id, profileId: nextAcc.id })
    } else {
      await navigate('muse', { profileId: nextAcc.id })
    }
  }

  return (
    <aside
      aria-label="Dock Serah-Terima ZIP"
      className="flex h-full shrink-0 flex-col border-r"
      style={{
        width: ASSIST_DOCK_WIDTH,
        background: 'var(--sidebar)',
        borderColor: 'var(--border)'
      }}
    >
      <div className="flex shrink-0 items-center justify-between border-b px-3 py-2.5" style={{ borderColor: 'var(--border)' }}>
        <div className="flex items-center gap-1.5">
          <FolderArchive size={15} style={{ color: 'var(--accent)' }} />
          <span className="text-[12px] font-bold">Serah-Terima ZIP</span>
        </div>
        <button
          type="button"
          onClick={() => void navigate('workflow')}
          className="text-[11px] font-semibold hover:underline"
          style={{ color: 'var(--accent)' }}
        >
          Ubah Alur
        </button>
      </div>

      {/* Pilih Proyek */}
      <div className="border-b px-3 py-2.5" style={{ borderColor: 'var(--border)' }}>
        <select
          value={project?.id ?? ''}
          onChange={(e) => {
            const id = e.target.value || null
            setSelectedProject(id)
            if (activeProfile) void window.akunMuse.view.setActiveProject(activeProfile.id, id)
          }}
          className="input-field h-8.5 w-full rounded-xl border px-2.5 text-[12px] font-semibold"
        >
          {snap.projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
            </option>
          ))}
        </select>
      </div>

      {project && manifest ? (
        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-3 py-2.5">
          {/* Langkah 1: Upload ZIP */}
          <div className="studio-card space-y-1.5 p-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold" style={{ color: 'var(--accent)' }}>
                1. UNGGAH PAKET .ZIP
              </span>
              <button
                type="button"
                disabled={building}
                onClick={() => void rebuildZip()}
                className="flex items-center gap-1 text-[10px] font-semibold hover:underline"
                style={{ color: 'var(--text-muted)' }}
                title="Rakit ulang folder & ZIP dari perubahan terbaru"
              >
                <RefreshCw size={10} className={building ? 'animate-spin' : ''} /> Rakit Ulang
              </button>
            </div>
            {pkg && pkg.existsOnDisk ? (
              <>
                <div className="rounded-lg border px-2.5 py-2" style={{ background: 'var(--online-soft)', borderColor: 'var(--online)' }}>
                  <div className="truncate text-[11.5px] font-bold" style={{ color: 'var(--online)' }} title={pkg.zipName}>
                    {pkg.zipName}
                  </div>
                  <div className="mt-0.5 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    {(pkg.zipSizeBytes / 1024).toFixed(1)} KB · {pkg.sceneCount} adegan · {pkg.assetCount} bahan
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void copyZipPath()}
                  className="btn-primary flex h-8.5 w-full items-center justify-center gap-1.5 rounded-xl text-[11.5px] font-semibold"
                >
                  {copiedPath ? <Check size={13} /> : <Copy size={13} />}
                  <span>{copiedPath ? 'Path ZIP Disalin!' : 'Salin Path File ZIP'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void window.akunMuse.workflow.revealPackageZip(pkg.id)}
                  className="flex h-8 w-full items-center justify-center gap-1.5 rounded-xl border text-[11.5px] font-semibold hover:bg-[var(--card-hover)]"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <FolderOpen size={13} /> Tampilkan ZIP (Drag &amp; Drop)
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={building}
                onClick={() => void rebuildZip()}
                className="btn-primary flex h-9 w-full items-center justify-center gap-1.5 rounded-xl text-[12px] font-semibold"
              >
                <FolderArchive size={14} /> {building ? 'Merakit ZIP…' : 'Rakit Paket ZIP Sekarang'}
              </button>
            )}
          </div>

          {/* Langkah 2: Tempel Instruksi */}
          <div className="studio-card space-y-1.5 p-2.5">
            <span className="text-[11px] font-bold" style={{ color: 'var(--accent)' }}>
              2. KIRIM INSTRUKSI KE MUSE
            </span>
            <button
              type="button"
              onClick={() => void copyPrompt()}
              className="flex h-8.5 w-full items-center justify-center gap-1.5 rounded-xl border text-[11.5px] font-semibold hover:bg-[var(--card-hover)]"
              style={{ background: 'var(--surface-subtle)', borderColor: 'var(--border-strong)' }}
            >
              {copiedPrompt ? <Check size={13} style={{ color: 'var(--online)' }} /> : <Copy size={13} />}
              <span>{copiedPrompt ? 'Disalin! Tekan Ctrl+V di Muse' : 'Salin Instruksi (Ctrl+V)'}</span>
            </button>
            <div
              className="max-h-24 overflow-y-auto rounded-lg border p-2 font-mono text-[10px] leading-relaxed whitespace-pre-wrap"
              style={{ background: 'var(--input-bg)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}
            >
              {handoffPrompt}
            </div>
          </div>

          {/* Langkah 3: Status & Rotasi */}
          <div className="studio-card space-y-1.5 p-2.5">
            <span className="text-[11px] font-bold" style={{ color: 'var(--accent)' }}>
              3. STATUS PENGERJAAN
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => void toggleRendering()}
                className="flex h-8 items-center justify-center gap-1 rounded-xl border text-[11px] font-semibold"
                style={
                  rt?.isRendering
                    ? { background: 'var(--accent-soft)', borderColor: 'var(--accent)', color: 'var(--accent)' }
                    : { borderColor: 'var(--border)', color: 'var(--text)' }
                }
              >
                <Radio size={12} className={rt?.isRendering ? 'animate-pulse-dot' : ''} />
                <span>{rt?.isRendering ? 'Dikerjakan' : 'Tahan Hidup'}</span>
              </button>
              <button
                type="button"
                onClick={() => void markDone()}
                className="flex h-8 items-center justify-center gap-1 rounded-xl border text-[11px] font-semibold hover:bg-[var(--online-soft)]"
                style={{ borderColor: 'var(--online)', color: 'var(--online)' }}
              >
                <CheckCircle2 size={12} /> Selesai
              </button>
            </div>
          </div>

          <div className="mt-auto space-y-1.5">
            <button
              type="button"
              onClick={() => void switchNextReady()}
              className="flex h-8.5 w-full items-center justify-center gap-1.5 rounded-xl border text-[11.5px] font-semibold hover:bg-[var(--card-hover)]"
              style={{ borderColor: 'var(--border)' }}
            >
              <span>Pindah ke Akun Siap</span>
              <ArrowRight size={13} />
            </button>
            <p className="text-center text-[10px] leading-snug" style={{ color: 'var(--text-muted)' }}>
              Video yang Anda unduh dari Muse otomatis tersimpan ke <strong>Paket &amp; Galeri</strong>.
            </p>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center px-4 text-center text-[12px]" style={{ color: 'var(--text-muted)' }}>
          <p>Belum ada proyek video.</p>
          <button type="button" onClick={() => void navigate('workflow')} className="btn-primary mt-3 rounded-full px-4 py-1.5 text-[12px] font-semibold">
            Buat Alur Produksi
          </button>
        </div>
      )}
    </aside>
  )
}
