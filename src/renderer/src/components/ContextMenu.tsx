import { useEffect, useRef } from 'react'
import {
  FolderInput,
  Moon,
  Pencil,
  Pin,
  PinOff,
  RefreshCcw,
  RotateCw,
  Trash2,
  Eraser
} from 'lucide-react'
import { useAppStore } from '../store/useAppStore'

/** Menu konteks profil (klik kanan / tombol ⋮): Reload, Hard Reload, Hibernate, Clear Cache, Edit, Pindah Folder, Hapus. */
export function ContextMenu(): React.JSX.Element | null {
  const menu = useAppStore((s) => s.contextMenu)
  const data = useAppStore((s) => s.data)
  const runtime = useAppStore((s) => s.runtime)
  const close = useAppStore((s) => s.closeContextMenu)
  const setModal = useAppStore((s) => s.setModal)
  const updateProfile = useAppStore((s) => s.updateProfile)
  const hibernateProfile = useAppStore((s) => s.hibernateProfile)
  const clearCacheOnly = useAppStore((s) => s.clearCacheOnly)
  const activateProfile = useAppStore((s) => s.activateProfile)
  const showToast = useAppStore((s) => s.showToast)
  const activeProfileId = useAppStore((s) => s.activeProfileId)
  const ref = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!menu) return
    const onDown = (e: MouseEvent): void => {
      if (ref.current && !ref.current.contains(e.target as Node)) close()
    }
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') close()
    }
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    window.addEventListener('resize', close)
    window.addEventListener('blur', close)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', close)
      window.removeEventListener('blur', close)
    }
  }, [menu, close])

  if (!menu) return null
  const profile = data.profiles.find((p) => p.id === menu.profileId)
  if (!profile) return null

  const isActive = activeProfileId === profile.id
  const rt = runtime[profile.id]
  const isLive = !!rt && rt.state !== 'sleeping'

  const run = (fn: () => Promise<void> | void): void => {
    close()
    void Promise.resolve(fn()).catch(() => undefined)
  }

  const navigateActive = async (action: 'reload' | 'hard-reload'): Promise<void> => {
    if (!isActive) await activateProfile(profile.id)
    await window.akunMuse.view.navigate(action)
  }

  const item =
    'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-[12.5px] transition-colors hover:bg-[var(--card-hover)]'

  const MENU_W = 214
  const MENU_H = 330
  const left = Math.max(8, Math.min(menu.x, window.innerWidth - MENU_W - 8))
  const top = Math.max(8, Math.min(menu.y, window.innerHeight - MENU_H - 8))

  return (
    <div
      ref={ref}
      className="fixed z-50 rounded-xl border p-1 animate-pop-in"
      style={{ left, top, width: MENU_W, background: 'var(--bg)', borderColor: 'var(--border)', boxShadow: 'var(--shadow)' }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="truncate px-2.5 pb-1 pt-1 text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
        {profile.name}
      </div>

      <button type="button" className={item} style={{ color: 'var(--text)' }} onClick={() => run(() => navigateActive('reload'))}>
        <RotateCw size={14} /> Muat Ulang <span className="ml-auto text-[10.5px]" style={{ color: 'var(--text-muted)' }}>Ctrl+R</span>
      </button>
      <button type="button" className={item} style={{ color: 'var(--text)' }} onClick={() => run(() => navigateActive('hard-reload'))}>
        <RefreshCcw size={14} /> Muat Ulang Keras <span className="ml-auto text-[10.5px]" style={{ color: 'var(--text-muted)' }}>⇧Ctrl+R</span>
      </button>
      <button
        type="button"
        className={`${item} disabled:opacity-40`}
        style={{ color: 'var(--text)' }}
        disabled={!isLive}
        onClick={() => run(() => hibernateProfile(profile.id))}
      >
        <Moon size={14} /> Tidurkan Akun
      </button>
      <button
        type="button"
        className={item}
        style={{ color: 'var(--text)' }}
        onClick={() =>
          run(async () => {
            await clearCacheOnly(profile.id)
            showToast(`Cache “${profile.name}” dibersihkan (tetap login)`, 'success')
          })
        }
      >
        <Eraser size={14} /> Bersihkan Cache Saja
      </button>

      <div className="my-1 border-t" style={{ borderColor: 'var(--border)' }} />

      <button
        type="button"
        className={item}
        style={{ color: 'var(--text)' }}
        onClick={() => run(() => updateProfile(profile.id, { isPinned: !profile.isPinned }))}
      >
        {profile.isPinned ? <PinOff size={14} /> : <Pin size={14} />}
        {profile.isPinned ? 'Lepas Sematan' : 'Pin ke Atas'}
      </button>
      <button
        type="button"
        className={item}
        style={{ color: 'var(--text)' }}
        onClick={() => {
          close()
          setModal({ type: 'profile', mode: 'edit', profileId: profile.id })
        }}
      >
        <Pencil size={14} /> Edit Profil
      </button>

      {/* Pindah folder */}
      <div className="my-1 border-t" style={{ borderColor: 'var(--border)' }} />
      <div className="flex items-center gap-2 px-2.5 pb-1 pt-0.5 text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
        <FolderInput size={12} /> Pindah Folder
      </div>
      <div className="max-h-36 overflow-y-auto">
        <button
          type="button"
          className={item}
          style={{ color: profile.folderId === null ? 'var(--accent)' : 'var(--text)' }}
          onClick={() => run(() => updateProfile(profile.id, { folderId: null }))}
        >
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: 'var(--text-muted)' }} /> Tanpa folder
        </button>
        {data.folders.map((f) => (
          <button
            key={f.id}
            type="button"
            className={item}
            style={{ color: profile.folderId === f.id ? 'var(--accent)' : 'var(--text)' }}
            onClick={() => run(() => updateProfile(profile.id, { folderId: f.id }))}
          >
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: profile.folderId === f.id ? 'var(--accent)' : 'var(--text-muted)' }} />
            <span className="truncate">{f.name}</span>
          </button>
        ))}
      </div>

      <div className="my-1 border-t" style={{ borderColor: 'var(--border)' }} />
      <button
        type="button"
        className={item}
        style={{ color: 'var(--danger)' }}
        onClick={() => {
          close()
          setModal({ type: 'confirm-delete-profile', profileId: profile.id })
        }}
      >
        <Trash2 size={14} /> Hapus Profil
      </button>
    </div>
  )
}
