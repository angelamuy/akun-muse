import { useMemo, useState } from 'react'
import {
  ChevronDown,
  ChevronRight,
  Folder as FolderIcon,
  FolderOpen,
  FolderPlus,
  MoreHorizontal,
  Pin,
  Plus,
  Search,
  Settings,
  X
} from 'lucide-react'
import type { Folder, Profile } from '../../../shared/types'
import { useAppStore } from '../store/useAppStore'
import { getOrderedProfiles } from '../utils/profileOrder'
import { BrandMark } from './BrandMark'
import { ProfileCard } from './ProfileCard'

type StatusFilter = 'all' | 'live' | 'sleeping'

function sortProfiles(list: Profile[]): Profile[] {
  return [...list].sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt - b.createdAt)
}

function sortFolders(list: Folder[]): Folder[] {
  return [...list].sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt - b.createdAt)
}

export function Sidebar(): React.JSX.Element {
  const data = useAppStore((s) => s.data)
  const runtime = useAppStore((s) => s.runtime)
  const search = useAppStore((s) => s.search)
  const setSearch = useAppStore((s) => s.setSearch)
  const setModal = useAppStore((s) => s.setModal)
  const updateFolder = useAppStore((s) => s.updateFolder)
  const showFolderContextMenu = useAppStore((s) => s.showFolderContextMenu)
  const compact = data.settings.sidebarCompact

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')

  const isLive = (profileId: string): boolean => {
    const st = runtime[profileId]?.state
    return st !== undefined && st !== 'sleeping'
  }

  const liveCount = data.profiles.filter((p) => isLive(p.id)).length
  const sleepingCount = data.profiles.length - liveCount
  const maxActive = Math.max(1, data.settings.maxActiveViews)
  const ramPct = Math.min(100, Math.round((liveCount / maxActive) * 100))

  const shortcutMap = useMemo(() => {
    const map = new Map<string, number>()
    getOrderedProfiles(data)
      .slice(0, 9)
      .forEach((id, idx) => map.set(id, idx + 1))
    return map
  }, [data])

  const query = search.trim().toLowerCase()
  const filtered = useMemo(() => {
    return data.profiles.filter((p) => {
      if (query && !p.name.toLowerCase().includes(query)) return false
      if (statusFilter === 'live') return isLive(p.id)
      if (statusFilter === 'sleeping') return !isLive(p.id)
      return true
    })
  }, [data.profiles, runtime, query, statusFilter])

  const pinned = sortProfiles(filtered.filter((p) => p.isPinned))
  const unpinned = filtered.filter((p) => !p.isPinned)
  const rootProfiles = sortProfiles(unpinned.filter((p) => p.folderId === null))
  const folders = sortFolders(data.folders)

  return (
    <aside
      className="flex h-full shrink-0 flex-col border-r transition-[width] duration-200"
      style={{ background: 'var(--sidebar)', borderColor: 'var(--border)', width: compact ? 68 : 280 }}
    >
      {/* Header brand */}
      <div className="flex h-12 shrink-0 items-center justify-between px-3">
        {compact ? (
          <div className="mx-auto">
            <BrandMark size={30} />
          </div>
        ) : (
          <>
            <div className="flex min-w-0 items-center gap-2">
              <BrandMark size={28} />
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="truncate text-[14px] font-semibold tracking-tight" style={{ color: 'var(--text)' }}>
                  Akun Muse
                </span>
                <span
                  className="shrink-0 rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold tracking-wide"
                  style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  muse.ai
                </span>
              </div>
            </div>
            <button
              type="button"
              title="Folder Baru"
              onClick={() => setModal({ type: 'folder', mode: 'create' })}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-[var(--card-hover)]"
              style={{ color: 'var(--text-muted)' }}
            >
              <FolderPlus size={16} />
            </button>
          </>
        )}
      </div>

      {/* Primary Action CTA */}
      <div className={compact ? 'flex justify-center pb-2.5' : 'px-3 pb-2.5'}>
        {compact ? (
          <button
            type="button"
            title="Tambah Akun (Ctrl+N)"
            onClick={() => setModal({ type: 'profile', mode: 'create', folderId: null })}
            className="btn-primary-gradient flex h-9 w-9 items-center justify-center rounded-full"
          >
            <Plus size={17} strokeWidth={2.4} />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setModal({ type: 'profile', mode: 'create', folderId: null })}
            className="btn-primary-gradient flex h-9 w-full items-center justify-center gap-2 rounded-full px-4 text-[12.5px] font-semibold"
          >
            <Plus size={15} strokeWidth={2.4} />
            <span>Tambah Akun</span>
            <span className="ml-auto rounded-full bg-white/18 px-1.5 py-0.5 font-mono text-[9.5px] font-medium text-white/95">
              Ctrl+N
            </span>
          </button>
        )}
      </div>

      {/* Search pill & status filter chips */}
      {!compact && (
        <div className="flex flex-col gap-2 px-3 pb-2.5">
          <div
            className="focus-ring flex h-8 items-center gap-2 rounded-full border px-3"
            style={{ background: 'var(--input-bg)', borderColor: 'var(--border)' }}
          >
            <Search size={13} style={{ color: 'var(--text-muted)' }} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari akun…"
              className="h-full w-full bg-transparent text-[12.5px] outline-none placeholder:text-[var(--text-muted)]"
              style={{ color: 'var(--text)' }}
            />
            {search && (
              <button
                type="button"
                title="Hapus pencarian"
                onClick={() => setSearch('')}
                className="flex h-4 w-4 items-center justify-center rounded-full hover:bg-[var(--card-hover)]"
                style={{ color: 'var(--text-muted)' }}
              >
                <X size={11} />
              </button>
            )}
          </div>

          {data.profiles.length >= 2 && (
            <div
              className="grid grid-cols-3 gap-1 rounded-full p-0.5"
              style={{ background: 'var(--surface-subtle)' }}
            >
              {(
                [
                  { id: 'all', label: 'Semua', count: data.profiles.length },
                  { id: 'live', label: 'Aktif', count: liveCount },
                  { id: 'sleeping', label: 'Tidur', count: sleepingCount }
                ] as const
              ).map((tab) => {
                const selected = statusFilter === tab.id
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStatusFilter(tab.id)}
                    className="flex h-6 items-center justify-center gap-1 rounded-full text-[11px] font-medium transition-all"
                    style={
                      selected
                        ? {
                            background: 'var(--surface)',
                            color: 'var(--text)',
                            boxShadow: 'var(--shadow-sm)'
                          }
                        : { color: 'var(--text-muted)' }
                    }
                  >
                    <span>{tab.label}</span>
                    <span
                      className="text-[10px] tabular-nums"
                      style={{ color: selected ? 'var(--accent)' : 'var(--text-muted)', opacity: selected ? 1 : 0.78 }}
                    >
                      {tab.count}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* Daftar akun */}
      <div className={`flex-1 overflow-y-auto ${compact ? 'px-2 pt-1' : 'px-2.5 pt-0.5'}`}>
        {data.profiles.length === 0 ? (
          compact ? null : (
            <div
              className="mx-1 mt-4 rounded-2xl border border-dashed px-4 py-6 text-center text-[12px] leading-relaxed"
              style={{ borderColor: 'var(--border-strong)', color: 'var(--text-muted)' }}
            >
              Belum ada akun tersimpan. Klik <span className="font-semibold" style={{ color: 'var(--text)' }}>Tambah Akun</span> di atas untuk memulai.
            </div>
          )
        ) : filtered.length === 0 ? (
          compact ? null : (
            <div className="mt-8 px-3 text-center text-[12px]" style={{ color: 'var(--text-muted)' }}>
              <p>
                {query
                  ? `Tidak ada akun yang cocok dengan “${search}”.`
                  : statusFilter === 'live'
                    ? 'Tidak ada akun yang sedang hidup di memori.'
                    : 'Semua akun sedang aktif.'}
              </p>
              {(query || statusFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('')
                    setStatusFilter('all')
                  }}
                  className="mt-2.5 rounded-full px-3 py-1 text-[11.5px] font-semibold transition-colors"
                  style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  Tampilkan semua
                </button>
              )}
            </div>
          )
        ) : (
          <div className="flex flex-col gap-1 pb-3">
            {pinned.length > 0 && (
              <div className="flex flex-col gap-1">
                {!compact && (
                  <div
                    className="flex items-center gap-1.5 px-2 pb-0.5 pt-1.5 text-[10.5px] font-semibold uppercase tracking-wider"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <Pin size={10} /> Disematkan
                  </div>
                )}
                {pinned.map((p) => (
                  <ProfileCard key={p.id} profile={p} compact={compact} shortcutIndex={shortcutMap.get(p.id)} />
                ))}
                {(rootProfiles.length > 0 || folders.length > 0) && (
                  <div className="mx-2 my-1.5 border-t" style={{ borderColor: 'var(--border)' }} />
                )}
              </div>
            )}

            {rootProfiles.map((p) => (
              <ProfileCard key={p.id} profile={p} compact={compact} shortcutIndex={shortcutMap.get(p.id)} />
            ))}

            {folders.map((folder) => {
              const items = sortProfiles(unpinned.filter((p) => p.folderId === folder.id))
              const totalInFolder = data.profiles.filter((p) => p.folderId === folder.id).length
              const isFiltered = Boolean(query || statusFilter !== 'all')
              if (isFiltered && items.length === 0) return null
              const collapsed = folder.isCollapsed && !isFiltered
              return (
                <div key={folder.id} className="mt-1.5">
                  {!compact ? (
                    <div
                      className="group flex h-7 items-center gap-1 rounded-xl px-1.5 transition-colors hover:bg-[var(--card-hover)]"
                      onContextMenu={(e) => {
                        e.preventDefault()
                        e.stopPropagation()
                        void showFolderContextMenu(folder.id)
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => void updateFolder(folder.id, { isCollapsed: !folder.isCollapsed })}
                        className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                        title={collapsed ? 'Bentangkan folder' : 'Lipat folder'}
                      >
                        {collapsed ? (
                          <ChevronRight size={13} style={{ color: 'var(--text-muted)' }} />
                        ) : (
                          <ChevronDown size={13} style={{ color: 'var(--text-muted)' }} />
                        )}
                        {collapsed ? (
                          <FolderIcon size={13} style={{ color: 'var(--text-muted)' }} />
                        ) : (
                          <FolderOpen size={13} style={{ color: 'var(--accent)' }} />
                        )}
                        <span className="truncate text-[12px] font-semibold" style={{ color: 'var(--text)' }}>
                          {folder.name}
                        </span>
                        <span
                          className="ml-auto rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums leading-none"
                          style={{ background: 'var(--surface-subtle)', color: 'var(--text-muted)' }}
                        >
                          {totalInFolder}
                        </span>
                      </button>
                      <button
                        type="button"
                        title="Opsi folder"
                        onClick={(e) => {
                          e.stopPropagation()
                          void showFolderContextMenu(folder.id)
                        }}
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full opacity-0 transition-opacity hover:bg-[var(--surface-subtle)] group-hover:opacity-100"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        <MoreHorizontal size={14} />
                      </button>
                    </div>
                  ) : (
                    <div className="mx-auto my-2 h-px w-6" style={{ background: 'var(--border)' }} />
                  )}

                  {!collapsed && (
                    <div className={`flex flex-col gap-1 ${compact ? '' : 'mt-1 pl-2'}`}>
                      {items.map((p) => (
                        <ProfileCard key={p.id} profile={p} compact={compact} shortcutIndex={shortcutMap.get(p.id)} />
                      ))}
                      {!compact && items.length === 0 && (
                        <div className="px-2.5 py-1.5 text-[11.5px] italic" style={{ color: 'var(--text-muted)' }}>
                          Folder kosong
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Footer: RAM pool indicator & Settings */}
      <div
        className={`shrink-0 border-t ${compact ? 'flex flex-col items-center gap-1.5 px-2 py-2.5' : 'flex items-center gap-2.5 px-3 py-2.5'}`}
        style={{ borderColor: 'var(--border)' }}
      >
        {compact ? (
          <>
            <span
              className="rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums"
              style={{ background: 'var(--surface-subtle)', color: 'var(--text-muted)' }}
              title={`${liveCount}/${maxActive} aktif · ${sleepingCount} tidur`}
            >
              {liveCount}/{maxActive}
            </span>
            <button
              type="button"
              title="Pengaturan"
              onClick={() => setModal({ type: 'settings' })}
              className="flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-[var(--card-hover)]"
              style={{ color: 'var(--text-muted)' }}
            >
              <Settings size={15} />
            </button>
          </>
        ) : (
          <>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[11px] font-medium tabular-nums" style={{ color: 'var(--text-muted)' }}>
                <span className="inline-block h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: 'var(--online)' }} />
                <span className="truncate">
                  {liveCount}/{maxActive} aktif · {sleepingCount} tidur
                </span>
              </div>
              <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full" style={{ background: 'var(--surface-subtle)' }}>
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${ramPct}%`,
                    background: ramPct >= 100 ? 'var(--accent)' : 'var(--online)'
                  }}
                />
              </div>
            </div>
            <button
              type="button"
              title="Pengaturan"
              onClick={() => setModal({ type: 'settings' })}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-[var(--card-hover)]"
              style={{ color: 'var(--text-muted)' }}
            >
              <Settings size={15} />
            </button>
          </>
        )}
      </div>
    </aside>
  )
}
