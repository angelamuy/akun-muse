import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ChevronDown,
  ChevronRight,
  Folder as FolderIcon,
  FolderOpen,
  FolderPlus,
  MoreHorizontal,
  Pencil,
  Pin,
  Plus,
  Search,
  Settings,
  Trash2,
  X
} from 'lucide-react'
import type { Folder, Profile } from '../../../shared/types'
import { useAppStore } from '../store/useAppStore'
import { ProfileCard } from './ProfileCard'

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
  const compact = data.settings.sidebarCompact

  const [folderMenu, setFolderMenu] = useState<{ x: number; y: number; folderId: string } | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!folderMenu) return
    const close = (e: MouseEvent): void => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setFolderMenu(null)
    }
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setFolderMenu(null)
    }
    window.addEventListener('mousedown', close)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', close)
      window.removeEventListener('keydown', onKey)
    }
  }, [folderMenu])

  const query = search.trim().toLowerCase()
  const filtered = useMemo(
    () => (query ? data.profiles.filter((p) => p.name.toLowerCase().includes(query)) : data.profiles),
    [data.profiles, query]
  )

  const pinned = sortProfiles(filtered.filter((p) => p.isPinned))
  const unpinned = filtered.filter((p) => !p.isPinned)
  const rootProfiles = sortProfiles(unpinned.filter((p) => p.folderId === null))
  const folders = sortFolders(data.folders)

  const liveCount = Object.values(runtime).filter((r) => r.state !== 'sleeping').length
  const sleepingCount = data.profiles.length - liveCount

  const folderMenuTarget = folderMenu ? data.folders.find((f) => f.id === folderMenu.folderId) : undefined

  return (
    <aside
      className="flex h-full shrink-0 flex-col border-r transition-[width] duration-200"
      style={{ background: 'var(--sidebar)', borderColor: 'var(--border)', width: compact ? 68 : 272 }}
    >
      {/* Header */}
      <div className="flex h-12 shrink-0 items-center justify-between px-3">
        {!compact && (
          <span className="text-[11px] font-semibold tracking-[0.14em]" style={{ color: 'var(--text-muted)' }}>
            AKUN MUSE
          </span>
        )}
        <div className={`flex items-center gap-1 ${compact ? 'mx-auto' : ''}`}>
          <button
            type="button"
            title="Tambah Akun (Ctrl+N)"
            onClick={() => setModal({ type: 'profile', mode: 'create', folderId: null })}
            className="flex h-7 w-7 items-center justify-center rounded-lg transition-colors hover:bg-[var(--card-hover)]"
            style={{ color: 'var(--text-muted)' }}
          >
            <Plus size={16} />
          </button>
          {!compact && (
            <button
              type="button"
              title="Folder Baru"
              onClick={() => setModal({ type: 'folder', mode: 'create' })}
              className="flex h-7 w-7 items-center justify-center rounded-lg transition-colors hover:bg-[var(--card-hover)]"
              style={{ color: 'var(--text-muted)' }}
            >
              <FolderPlus size={15} />
            </button>
          )}
        </div>
      </div>

      {/* Pencarian */}
      {!compact && (
        <div className="px-3 pb-2">
          <div
            className="flex h-8 items-center gap-2 rounded-lg border px-2.5"
            style={{ background: 'var(--input-bg)', borderColor: 'var(--border)' }}
          >
            <Search size={13} style={{ color: 'var(--text-muted)' }} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari akun..."
              className="h-full w-full bg-transparent text-[12.5px] outline-none placeholder:text-[var(--text-muted)]"
              style={{ color: 'var(--text)' }}
            />
            {search && (
              <button type="button" onClick={() => setSearch('')} style={{ color: 'var(--text-muted)' }}>
                <X size={13} />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Daftar akun */}
      <div className={`flex-1 overflow-y-auto ${compact ? 'px-2 pt-1' : 'px-2.5 pt-1'}`}>
        {data.profiles.length === 0 ? (
          compact ? null : (
            <div className="mt-8 px-3 text-center text-[12px]" style={{ color: 'var(--text-muted)' }}>
              Belum ada akun. Klik <span className="font-medium">+</span> untuk menambah akun Muse pertama Anda.
            </div>
          )
        ) : filtered.length === 0 ? (
          compact ? null : (
            <div className="mt-8 px-3 text-center text-[12px]" style={{ color: 'var(--text-muted)' }}>
              Tidak ada akun yang cocok dengan “{search}”.
            </div>
          )
        ) : (
          <div className="flex flex-col gap-1 pb-3">
            {pinned.length > 0 && (
              <div className="flex flex-col gap-1">
                {!compact && (
                  <div className="flex items-center gap-1.5 px-1.5 pb-0.5 pt-1.5 text-[10.5px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    <Pin size={11} /> Disematkan
                  </div>
                )}
                {pinned.map((p) => (
                  <ProfileCard key={p.id} profile={p} compact={compact} />
                ))}
                {(rootProfiles.length > 0 || folders.length > 0) && (
                  <div className="mx-1 my-1.5 border-t" style={{ borderColor: 'var(--border)' }} />
                )}
              </div>
            )}

            {rootProfiles.map((p) => (
              <ProfileCard key={p.id} profile={p} compact={compact} />
            ))}

            {folders.map((folder) => {
              const items = sortProfiles(unpinned.filter((p) => p.folderId === folder.id))
              const totalInFolder = data.profiles.filter((p) => p.folderId === folder.id).length
              const collapsed = folder.isCollapsed && !query
              return (
                <div key={folder.id} className="mt-1">
                  {!compact ? (
                    <div className="group flex h-7 items-center gap-1 rounded-lg px-1.5 hover:bg-[var(--card-hover)]">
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
                          <FolderOpen size={13} style={{ color: 'var(--text-muted)' }} />
                        )}
                        <span className="truncate text-[12px] font-semibold" style={{ color: 'var(--text)' }}>
                          {folder.name}
                        </span>
                        <span className="ml-auto text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                          ({totalInFolder})
                        </span>
                      </button>
                      <button
                        type="button"
                        title="Opsi folder"
                        onClick={(e) => {
                          e.stopPropagation()
                          setFolderMenu({ x: e.clientX, y: e.clientY, folderId: folder.id })
                        }}
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md opacity-0 transition-opacity hover:bg-[var(--card-hover)] group-hover:opacity-100"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        <MoreHorizontal size={14} />
                      </button>
                    </div>
                  ) : (
                    <div className="mx-auto my-1.5 h-px w-6" style={{ background: 'var(--border)' }} />
                  )}

                  {!collapsed && (
                    <div className={`flex flex-col gap-1 ${compact ? '' : 'mt-0.5 pl-2'}`}>
                      {items.map((p) => (
                        <ProfileCard key={p.id} profile={p} compact={compact} />
                      ))}
                      {!compact && items.length === 0 && (
                        <div className="px-2 py-1 text-[11.5px] italic" style={{ color: 'var(--text-muted)' }}>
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

      {/* Footer */}
      <div
        className="flex h-10 shrink-0 items-center justify-between border-t px-3"
        style={{ borderColor: 'var(--border)' }}
      >
        {!compact ? (
          <span className="text-[11.5px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
            <span style={{ color: 'var(--online)' }}>●</span> {liveCount} aktif • {sleepingCount} tidur
          </span>
        ) : (
          <span className="mx-auto text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
            {liveCount}
          </span>
        )}
        <button
          type="button"
          title="Pengaturan"
          onClick={() => setModal({ type: 'settings' })}
          className="flex h-7 w-7 items-center justify-center rounded-lg transition-colors hover:bg-[var(--card-hover)]"
          style={{ color: 'var(--text-muted)' }}
        >
          <Settings size={15} />
        </button>
      </div>

      {/* Menu konteks folder */}
      {folderMenu && folderMenuTarget && (
        <div
          ref={menuRef}
          className="fixed z-50 min-w-[170px] rounded-xl border p-1 shadow-xl animate-pop-in"
          style={{ left: Math.min(folderMenu.x, window.innerWidth - 190), top: Math.min(folderMenu.y, window.innerHeight - 140), background: 'var(--bg)', borderColor: 'var(--border)', boxShadow: 'var(--shadow)' }}
        >
          <button
            type="button"
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12.5px] hover:bg-[var(--card-hover)]"
            onClick={() => {
              setFolderMenu(null)
              setModal({ type: 'profile', mode: 'create', folderId: folderMenuTarget.id })
            }}
          >
            <Plus size={14} /> Tambah Akun di Folder
          </button>
          <button
            type="button"
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12.5px] hover:bg-[var(--card-hover)]"
            onClick={() => {
              setFolderMenu(null)
              setModal({ type: 'folder', mode: 'edit', folderId: folderMenuTarget.id })
            }}
          >
            <Pencil size={14} /> Ganti Nama Folder
          </button>
          <button
            type="button"
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12.5px] hover:bg-[var(--card-hover)]"
            onClick={() => {
              setFolderMenu(null)
              setModal({ type: 'confirm-delete-folder', folderId: folderMenuTarget.id })
            }}
            style={{ color: 'var(--danger)' }}
          >
            <Trash2 size={14} /> Hapus Folder
          </button>
        </div>
      )}
    </aside>
  )
}
