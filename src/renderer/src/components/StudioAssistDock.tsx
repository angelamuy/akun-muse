import { useMemo, useState } from 'react'
import {
  ArrowRight,
  Check,
  Copy,
  FolderArchive,
  FolderOpen,
  GripVertical,
  Radio,
  RefreshCw,
  Send
} from 'lucide-react'
import { ASSIST_DOCK_WIDTH } from '../../../shared/constants'
import { buildProductionKitManifest, pickBestAccountForProject } from '../../../shared/workflow-compiler'
import { useAppStore } from '../store/useAppStore'

/**
 * Dock Serah-Terima `.ZIP` yang ringkas di sisi kiri `muse.ai` (276px).
 * - Kartu `.ZIP` bisa langsung di-drag & drop ke halaman Muse atau folder lain.
 * - Tombol 1-klik "Masukkan ZIP & Instruksi ke Muse" + checkbox opsional kirim otomatis.
 */
export function StudioAssistDock(): React.JSX.Element {
  const snap = useAppStore((s) => s.snap)
  const selectedProjectId = useAppStore((s) => s.selectedProjectId)
  const selectedProfileId = useAppStore((s) => s.selectedProfileId)
  const setSelectedProject = useAppStore((s) => s.setSelectedProject)
  const navigate = useAppStore((s) => s.navigate)
  const showToast = useAppStore((s) => s.showToast)

  const [building, setBuilding] = useState(false)
  const [injecting, setInjecting] = useState(false)
  const [autoSend, setAutoSend] = useState(false)
  const [copiedPrompt, setCopiedPrompt] = useState(false)
  const [lastInjectMsg, setLastInjectMsg] = useState<string | null>(null)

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
        showToast(`Paket “${res.pkg.zipName}” siap diseret.`, 'success')
      } else {
        showToast(res.reason ?? 'Gagal merakit ZIP.', 'error')
      }
    } finally {
      setBuilding(false)
    }
  }

  const injectNow = async (): Promise<void> => {
    if (!project) return
    setInjecting(true)
    setLastInjectMsg(null)
    try {
      const res = await window.akunMuse.workflow.injectToMuse({ projectId: project.id, autoSend })
      setLastInjectMsg(res.message)
    } finally {
      setInjecting(false)
    }
  }

  const copyPrompt = async (): Promise<void> => {
    if (!handoffPrompt) return
    await window.akunMuse.workspace.copyText(handoffPrompt)
    setCopiedPrompt(true)
    showToast('Instruksi disalin. Tekan Ctrl+V di kotak chat Muse.', 'success')
    setTimeout(() => setCopiedPrompt(false), 1800)
  }

  const toggleRendering = async (): Promise<void> => {
    if (!activeProfile || !project) return
    const next = !(rt?.isRendering ?? false)
    await window.akunMuse.view.setRendering(activeProfile.id, next, next ? project.id : null)
    showToast(next ? 'Akun ditahan tetap hidup.' : 'Tanda render dimatikan.', 'info')
  }

  const switchNextReady = async (): Promise<void> => {
    const others = snap.profiles.filter((p) => p.id !== selectedProfileId)
    const nextAcc = pickBestAccountForProject(others, snap.runtime, null)
    if (!nextAcc) {
      showToast('Tidak ada akun Siap lain saat ini.', 'info')
      return
    }
    await navigate('muse', { profileId: nextAcc.id })
  }

  return (
    <aside
      aria-label="Dock Paket ZIP"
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
          <span className="text-[12px] font-bold">Paket ZIP</span>
        </div>
        <button
          type="button"
          onClick={() => void navigate('create')}
          className="text-[11px] font-semibold hover:underline"
          style={{ color: 'var(--accent)' }}
        >
          Edit Paket
        </button>
      </div>

      {/* Pilihan Paket */}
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
        <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-3 py-3">
          {/* Kartu Drag & Drop ZIP */}
          <div className="studio-card space-y-2 p-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[10.5px] font-bold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
                Seret ke Muse
              </span>
              <button
                type="button"
                disabled={building}
                onClick={() => void rebuildZip()}
                className="flex items-center gap-1 text-[10.5px] font-semibold hover:underline"
                style={{ color: 'var(--text-muted)' }}
              >
                <RefreshCw size={10} className={building ? 'animate-spin' : ''} /> Rakit Ulang
              </button>
            </div>

            {pkg && pkg.existsOnDisk ? (
              <div
                draggable
                onDragStart={(e) => {
                  e.preventDefault()
                  window.akunMuse.workflow.startDragZip(pkg.id)
                }}
                title="Tarik kartu ini langsung ke kolom unggah Muse atau folder komputer"
                className="flex cursor-grab items-center gap-2 rounded-xl border p-2.5 select-none active:cursor-grabbing"
                style={{
                  background: 'var(--online-soft)',
                  borderColor: 'var(--online)'
                }}
              >
                <GripVertical size={15} className="shrink-0" style={{ color: 'var(--online)' }} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[11.5px] font-bold" style={{ color: 'var(--online)' }}>
                    {pkg.zipName}
                  </div>
                  <div className="truncate text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    {(pkg.zipSizeBytes / 1024).toFixed(1)} KB · {pkg.assetCount} bahan
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    void window.akunMuse.workflow.revealPackageZip(pkg.id)
                  }}
                  title="Buka lokasi ZIP"
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg hover:bg-[var(--card-hover)]"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <FolderOpen size={12} />
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={building}
                onClick={() => void rebuildZip()}
                className="flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed text-[11.5px] font-semibold hover:bg-[var(--card-hover)]"
                style={{ borderColor: 'var(--border-strong)', color: 'var(--text)' }}
              >
                <FolderArchive size={13} /> {building ? 'Merakit…' : 'Buat File ZIP Dulu'}
              </button>
            )}
          </div>

          {/* 1-Klik Kirim Otomatis */}
          <div className="studio-card space-y-2 p-2.5">
            <button
              type="button"
              disabled={injecting}
              onClick={() => void injectNow()}
              className="btn-primary flex h-9.5 w-full items-center justify-center gap-1.5 rounded-xl px-2 text-[11.5px] font-semibold"
            >
              <Send size={13} />
              <span className="truncate">{injecting ? 'Memasukkan…' : 'Masukkan ZIP & Instruksi'}</span>
            </button>

            <label className="flex cursor-pointer items-center gap-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
              <input
                type="checkbox"
                checked={autoSend}
                onChange={(e) => setAutoSend(e.target.checked)}
                className="h-3.5 w-3.5 rounded accent-[var(--accent)]"
              />
              <span>Langsung tekan Kirim otomatis</span>
            </label>

            {lastInjectMsg && (
              <p
                className="rounded-lg border px-2 py-1.5 text-[10.5px] leading-snug"
                style={{ background: 'var(--surface-subtle)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}
              >
                {lastInjectMsg}
              </p>
            )}

            <button
              type="button"
              onClick={() => void copyPrompt()}
              className="flex h-8 w-full items-center justify-center gap-1.5 rounded-xl border text-[11px] font-semibold hover:bg-[var(--card-hover)]"
              style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
            >
              {copiedPrompt ? <Check size={12} style={{ color: 'var(--online)' }} /> : <Copy size={12} />}
              <span>{copiedPrompt ? 'Disalin!' : 'Salin Instruksi'}</span>
            </button>
          </div>

          {/* Baris Aksi Cepat Bawah */}
          <div className="mt-auto grid grid-cols-2 gap-1.5 pt-2">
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
              <span>{rt?.isRendering ? 'Dikerjakan' : 'Tahan Render'}</span>
            </button>
            <button
              type="button"
              onClick={() => void switchNextReady()}
              className="flex h-8 items-center justify-center gap-1 rounded-xl border text-[11px] font-semibold hover:bg-[var(--card-hover)]"
              style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
            >
              <span>Akun Siap</span>
              <ArrowRight size={12} />
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center px-4 text-center text-[12px]" style={{ color: 'var(--text-muted)' }}>
          <p>Belum ada paket.</p>
          <button
            type="button"
            onClick={() => void navigate('create')}
            className="btn-primary mt-3 rounded-full px-4 py-1.5 text-[12px] font-semibold"
          >
            Buat Paket
          </button>
        </div>
      )}
    </aside>
  )
}
