import { useMemo, useState } from 'react'
import {
  Copy,
  FilePlus2,
  FolderOpen,
  Image as ImageIcon,
  Music,
  Plus,
  Search,
  Trash2,
  Video
} from 'lucide-react'
import type { ReferenceRole } from '../../../shared/cinema-catalog'
import { useAppStore } from '../store/useAppStore'

type VaultFilter = 'all' | 'output' | 'reference'

export function MediaVaultView(): React.JSX.Element {
  const snap = useAppStore((s) => s.snap)
  const selectedShotId = useAppStore((s) => s.selectedShotId)
  const showToast = useAppStore((s) => s.showToast)

  const [filter, setFilter] = useState<VaultFilter>('all')
  const [query, setQuery] = useState('')

  const activeShot = snap.shots.find((s) => s.id === selectedShotId) ?? snap.shots[0] ?? null

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return snap.media.filter((m) => {
      if (filter !== 'all' && m.assetKind !== filter) return false
      if (!q) return true
      return m.originalName.toLowerCase().includes(q)
    })
  }, [snap.media, filter, query])

  const handleImport = async (): Promise<void> => {
    const res = await window.akunMuse.media.importReferences(null)
    if (res.imported.length > 0) {
      showToast(`${res.imported.length} aset referensi ditambahkan ke Galeri.`, 'success')
    }
    if (res.skipped.length > 0) {
      showToast(`${res.skipped.length} berkas dilewati: ${res.skipped[0].reason}`, 'error')
    }
  }

  const handleUseInShot = async (mediaId: string, kind: string): Promise<void> => {
    if (!activeShot) {
      showToast('Buat atau pilih Shot di Cinema Studio terlebih dahulu.', 'info')
      return
    }
    const role: ReferenceRole = kind === 'video' ? 'extend_clip' : 'character'
    await window.akunMuse.media.linkToShot(mediaId, activeShot.id, role)
    showToast(`Aset ditambahkan ke “${activeShot.title}”.`, 'success')
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto px-5 py-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-[19px] font-bold tracking-tight">Galeri &amp; Aset</h1>
          <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
            Hasil video dari Muse dan aset referensi (@Image / @Video / @Audio) dalam satu brankas lokal.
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
            <FilePlus2 size={14} /> + Impor Referensi
          </button>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {(
          [
            { id: 'all', label: `Semua (${snap.media.length})` },
            { id: 'output', label: `Video Hasil Muse (${snap.media.filter((m) => m.assetKind === 'output').length})` },
            { id: 'reference', label: `Aset Referensi (${snap.media.filter((m) => m.assetKind === 'reference').length})` }
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setFilter(item.id)}
            className={`rounded-full px-3.5 py-1.5 text-[12px] font-semibold ${filter === item.id ? 'chip-active border' : 'chip'}`}
          >
            {item.label}
          </button>
        ))}

        <div
          className="ml-auto flex h-8.5 min-w-[200px] items-center gap-2 rounded-full border px-3"
          style={{ background: 'var(--input-bg)', borderColor: 'var(--border)' }}
        >
          <Search size={13} style={{ color: 'var(--text-muted)' }} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nama file…"
            className="h-full w-full bg-transparent text-[12px] outline-none"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div
          className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed p-10 text-center"
          style={{ borderColor: 'var(--border-strong)', color: 'var(--text-muted)' }}
        >
          <Video size={32} style={{ color: 'var(--accent)' }} />
          <p className="mt-2 text-[13px] font-semibold" style={{ color: 'var(--text)' }}>
            Galeri masih kosong
          </p>
          <p className="mt-1 max-w-md text-[12px]">
            Video yang Anda unduh dari layar Muse otomatis masuk ke sini, atau impor gambar/klip referensi Anda sekarang.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.map((m) => {
            const owner = m.profileId ? snap.profiles.find((p) => p.id === m.profileId)?.alias : m.detachedFromAlias
            return (
              <article key={m.id} className="studio-card flex flex-col overflow-hidden">
                <div className="relative flex aspect-video items-center justify-center bg-black/80">
                  {m.existsOnDisk === false ? (
                    <span className="text-[11px] font-semibold" style={{ color: 'var(--danger)' }}>
                      File tidak ditemukan
                    </span>
                  ) : m.mediaKind === 'video' ? (
                    <video src={m.vaultUrl} controls preload="metadata" className="h-full w-full object-contain" />
                  ) : m.mediaKind === 'image' ? (
                    <img src={m.vaultUrl} alt={m.originalName} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex flex-col items-center gap-2 p-3 text-white">
                      <Music size={26} />
                      <audio src={m.vaultUrl} controls className="w-full" />
                    </div>
                  )}
                  <span
                    className="absolute top-2 left-2 rounded-full px-2 py-0.5 text-[9.5px] font-bold uppercase"
                    style={{
                      background: m.assetKind === 'output' ? 'rgba(13,148,104,0.88)' : 'rgba(49,94,251,0.88)',
                      color: '#fff'
                    }}
                  >
                    {m.assetKind === 'output' ? 'Hasil Muse' : 'Referensi'}
                  </span>
                </div>
                <div className="flex flex-1 flex-col p-3">
                  <div className="flex items-center gap-1.5">
                    {m.mediaKind === 'image' ? <ImageIcon size={13} /> : m.mediaKind === 'audio' ? <Music size={13} /> : <Video size={13} />}
                    <div className="truncate text-[12px] font-semibold" title={m.originalName}>
                      {m.originalName}
                    </div>
                  </div>
                  <div className="mt-1 text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                    {(m.sizeBytes / (1024 * 1024)).toFixed(2)} MB
                    {owner ? ` · ${owner}` : ''}
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    {activeShot && (
                      <button
                        type="button"
                        onClick={() => void handleUseInShot(m.id, m.mediaKind)}
                        className="chip-active flex h-7 flex-1 items-center justify-center gap-1 rounded-lg border px-2 text-[10.5px] font-semibold"
                      >
                        <Plus size={11} /> Pakai di Shot
                      </button>
                    )}
                    <button
                      type="button"
                      title="Salin path file"
                      onClick={() =>
                        void window.akunMuse.media.copyPath(m.id).then(() => showToast('Path disalin.', 'success'))
                      }
                      className="flex h-7 w-7 items-center justify-center rounded-lg border hover:bg-[var(--card-hover)]"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      <Copy size={12} />
                    </button>
                    <button
                      type="button"
                      title="Buka di Explorer"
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
                        if (window.confirm(`Hapus “${m.originalName}” dari Galeri?`)) {
                          void window.akunMuse.media.delete(m.id)
                        }
                      }}
                      className="flex h-7 w-7 items-center justify-center rounded-lg border hover:bg-[var(--danger-soft)]"
                      style={{ borderColor: 'var(--border)', color: 'var(--danger)' }}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
