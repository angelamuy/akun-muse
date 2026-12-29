import { useMemo, useState } from 'react'
import {
  ArrowRight,
  Copy,
  FilePlus2,
  FolderArchive,
  FolderOpen,
  Image as ImageIcon,
  Music,
  Plus,
  Search,
  Trash2,
  Video
} from 'lucide-react'
import { useAppStore } from '../store/useAppStore'

export function PackagesVaultView(): React.JSX.Element {
  const snap = useAppStore((s) => s.snap)
  const selectedProjectId = useAppStore((s) => s.selectedProjectId)
  const showToast = useAppStore((s) => s.showToast)

  const [tab, setTab] = useState<'packages' | 'media'>('packages')
  const [query, setQuery] = useState('')

  const activeProject = snap.projects.find((p) => p.id === selectedProjectId) ?? snap.projects[0] ?? null

  const filteredPackages = useMemo(() => {
    const q = query.trim().toLowerCase()
    return snap.packages.filter((k) => !q || k.zipName.toLowerCase().includes(q) || k.projectTitle.toLowerCase().includes(q))
  }, [snap.packages, query])

  const filteredMedia = useMemo(() => {
    const q = query.trim().toLowerCase()
    return snap.media.filter((m) => !q || m.originalName.toLowerCase().includes(q))
  }, [snap.media, query])

  const handleImport = async (): Promise<void> => {
    const res = await window.akunMuse.media.importReferences(null)
    if (res.imported.length > 0) showToast(`${res.imported.length} bahan ditambahkan ke Galeri.`, 'success')
    if (res.skipped.length > 0) showToast(`${res.skipped.length} dilewati: ${res.skipped[0].reason}`, 'error')
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto px-5 py-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-[19px] font-bold tracking-tight">Paket &amp; Galeri</h1>
          <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
            Arsip <strong>.ZIP</strong> siap kirim ke Muse, video hasil unduhan, dan bahan referensi lokal.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void window.akunMuse.workspace.openFolder('media')}
            className="flex h-8.5 items-center gap-1.5 rounded-full border px-3.5 text-[12px] font-semibold hover:bg-[var(--card-hover)]"
            style={{ borderColor: 'var(--border)' }}
          >
            <FolderOpen size={14} /> Buka Folder
          </button>
          <button
            type="button"
            onClick={() => void handleImport()}
            className="btn-primary flex h-8.5 items-center gap-1.5 rounded-full px-4 text-[12px] font-semibold"
          >
            <FilePlus2 size={14} /> + Impor Bahan
          </button>
        </div>
      </div>

      {/* Tabs + Search */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setTab('packages')}
          className={`rounded-full px-4 py-1.5 text-[12px] font-semibold ${tab === 'packages' ? 'chip-active border' : 'chip'}`}
        >
          Paket ZIP Siap Kirim ({snap.packages.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('media')}
          className={`rounded-full px-4 py-1.5 text-[12px] font-semibold ${tab === 'media' ? 'chip-active border' : 'chip'}`}
        >
          Video Hasil &amp; Bahan ({snap.media.length})
        </button>

        <div
          className="ml-auto flex h-8.5 min-w-[200px] items-center gap-2 rounded-full border px-3"
          style={{ background: 'var(--input-bg)', borderColor: 'var(--border)' }}
        >
          <Search size={13} style={{ color: 'var(--text-muted)' }} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari…"
            className="h-full w-full bg-transparent text-[12px] outline-none"
          />
        </div>
      </div>

      {tab === 'packages' && (
        filteredPackages.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed p-10 text-center" style={{ borderColor: 'var(--border-strong)', color: 'var(--text-muted)' }}>
            <FolderArchive size={34} style={{ color: 'var(--accent)' }} />
            <p className="mt-2 text-[13px] font-semibold" style={{ color: 'var(--text)' }}>Belum ada paket ZIP dirakit</p>
            <p className="mt-1 max-w-md text-[12px]">
              Susun alur video di menu <strong>Alur Produksi</strong> lalu klik <strong>Rakit Folder &amp; Paket ZIP</strong> pada Langkah 4.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {filteredPackages.map((k) => (
              <article key={k.id} className="studio-card flex flex-col gap-3 p-4">
                <div className="flex items-start gap-2.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>
                    <FolderArchive size={20} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13px] font-bold" title={k.zipName}>{k.zipName}</div>
                    <div className="truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>{k.projectTitle}</div>
                    <div className="mt-1 text-[10.5px]" style={{ color: k.existsOnDisk === false ? 'var(--danger)' : 'var(--text-muted)' }}>
                      {k.existsOnDisk === false
                        ? 'File ZIP tidak ditemukan di disk'
                        : `${(k.zipSizeBytes / 1024).toFixed(1)} KB · ${k.sceneCount} adegan · ${k.totalDurationSec}d · ${k.assetCount} bahan`}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void window.akunMuse.workflow.launchPackageInMuse({ projectId: k.projectId })}
                    className="btn-primary flex h-8 flex-1 items-center justify-center gap-1 rounded-xl px-3 text-[11.5px] font-semibold"
                  >
                    <span>Serahkan ke Muse</span>
                    <ArrowRight size={13} />
                  </button>
                  <button
                    type="button"
                    title="Salin Path ZIP"
                    onClick={() =>
                      void window.akunMuse.workflow.copyPackageZipPath(k.id).then(() => showToast('Path ZIP disalin.', 'success'))
                    }
                    className="flex h-8 w-8 items-center justify-center rounded-xl border hover:bg-[var(--card-hover)]"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    <Copy size={13} />
                  </button>
                  <button
                    type="button"
                    title="Tampilkan di Explorer"
                    onClick={() => void window.akunMuse.workflow.revealPackageZip(k.id)}
                    className="flex h-8 w-8 items-center justify-center rounded-xl border hover:bg-[var(--card-hover)]"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    <FolderOpen size={13} />
                  </button>
                  <button
                    type="button"
                    title="Hapus Paket"
                    onClick={() => {
                      if (window.confirm(`Hapus paket “${k.zipName}” beserta foldernya?`)) {
                        void window.akunMuse.workflow.deletePackage(k.id)
                      }
                    }}
                    className="flex h-8 w-8 items-center justify-center rounded-xl border hover:bg-[var(--danger-soft)]"
                    style={{ borderColor: 'var(--border)', color: 'var(--danger)' }}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )
      )}

      {tab === 'media' && (
        filteredMedia.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed p-10 text-center" style={{ borderColor: 'var(--border-strong)', color: 'var(--text-muted)' }}>
            <Video size={32} style={{ color: 'var(--accent)' }} />
            <p className="mt-2 text-[13px] font-semibold" style={{ color: 'var(--text)' }}>Galeri media masih kosong</p>
            <p className="mt-1 text-[12px]">Impor gambar/video/audio referensi atau unduh video dari Muse.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filteredMedia.map((m) => (
              <article key={m.id} className="studio-card flex flex-col overflow-hidden">
                <div className="relative flex aspect-video items-center justify-center bg-black/80">
                  {m.existsOnDisk === false ? (
                    <span className="text-[11px]" style={{ color: 'var(--danger)' }}>File hilang</span>
                  ) : m.mediaKind === 'video' ? (
                    <video src={m.vaultUrl} controls preload="metadata" className="h-full w-full object-contain" />
                  ) : m.mediaKind === 'image' ? (
                    <img src={m.vaultUrl} alt={m.originalName} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex flex-col items-center gap-2 p-3 text-white">
                      <Music size={24} />
                      <audio src={m.vaultUrl} controls className="w-full" />
                    </div>
                  )}
                  <span
                    className="absolute top-2 left-2 rounded-full px-2 py-0.5 text-[9.5px] font-bold uppercase"
                    style={{ background: m.assetKind === 'output' ? 'rgba(13,148,104,0.88)' : 'rgba(49,94,251,0.88)', color: '#fff' }}
                  >
                    {m.assetKind === 'output' ? 'Hasil Muse' : 'Referensi'}
                  </span>
                </div>
                <div className="flex flex-1 flex-col p-3">
                  <div className="flex items-center gap-1.5">
                    {m.mediaKind === 'image' ? <ImageIcon size={13} /> : m.mediaKind === 'audio' ? <Music size={13} /> : <Video size={13} />}
                    <div className="truncate text-[12px] font-semibold" title={m.originalName}>{m.originalName}</div>
                  </div>
                  <div className="mt-1 text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                    {(m.sizeBytes / (1024 * 1024)).toFixed(2)} MB
                  </div>
                  <div className="mt-3 flex items-center gap-1.5">
                    {activeProject && (
                      <button
                        type="button"
                        onClick={() =>
                          void window.akunMuse.media
                            .attachToProject(m.id, activeProject.id, m.mediaKind === 'video' ? 'extend_clip' : 'product')
                            .then(() => showToast(`Ditambahkan ke “${activeProject.title}”.`, 'success'))
                        }
                        className="chip-active flex h-7 flex-1 items-center justify-center gap-1 rounded-lg border px-2 text-[10.5px] font-semibold"
                      >
                        <Plus size={11} /> Pakai di Proyek
                      </button>
                    )}
                    <button
                      type="button"
                      title="Explorer"
                      onClick={() => void window.akunMuse.workspace.revealFile(m.id)}
                      className="flex h-7 w-7 items-center justify-center rounded-lg border hover:bg-[var(--card-hover)]"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      <FolderOpen size={12} />
                    </button>
                    <button
                      type="button"
                      title="Hapus"
                      onClick={() => {
                        if (window.confirm(`Hapus “${m.originalName}”?`)) void window.akunMuse.media.delete(m.id)
                      }}
                      className="flex h-7 w-7 items-center justify-center rounded-lg border hover:bg-[var(--danger-soft)]"
                      style={{ borderColor: 'var(--border)', color: 'var(--danger)' }}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )
      )}
    </div>
  )
}
