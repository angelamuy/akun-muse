import { useEffect, useRef } from 'react'
import { Sidebar } from './components/Sidebar'
import { TopControlStrip } from './components/TopControlStrip'
import { EmptyState } from './components/EmptyState'
import { CrashRecoveryOverlay } from './components/CrashRecoveryOverlay'
import { SleepingState } from './components/SleepingState'
import { BrandMark } from './components/BrandMark'
import {
  ConfirmDeleteFolderModal,
  ConfirmDeleteProfileModal,
  FolderModal,
  ProfileModal,
  SettingsModal
} from './components/modals'
import { useAppStore } from './store/useAppStore'
import { useViewportSync } from './hooks/useViewportSync'
import { useShortcuts } from './hooks/useShortcuts'

function resolveSystemDark(): boolean {
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

export default function App(): React.JSX.Element {
  const ready = useAppStore((s) => s.ready)
  const init = useAppStore((s) => s.init)
  const data = useAppStore((s) => s.data)
  const runtime = useAppStore((s) => s.runtime)
  const activeProfileId = useAppStore((s) => s.activeProfileId)
  const activateProfile = useAppStore((s) => s.activateProfile)
  const modal = useAppStore((s) => s.modal)
  const setModal = useAppStore((s) => s.setModal)
  const overlaySnapshot = useAppStore((s) => s.overlaySnapshot)
  const setOverlaySnapshot = useAppStore((s) => s.setOverlaySnapshot)
  const setIsDark = useAppStore((s) => s.setIsDark)

  const viewportRef = useRef<HTMLDivElement | null>(null)
  useViewportSync(viewportRef)
  useShortcuts()

  // Muat data awal dari Main.
  useEffect(() => {
    void init().catch((err) => console.error('Gagal memuat workspace:', err))
  }, [init])

  // Terapkan tema (light / dark / system) ke <html>.
  useEffect(() => {
    const apply = (): void => {
      const mode = data.settings.theme
      const dark = mode === 'dark' || (mode === 'system' && resolveSystemDark())
      document.documentElement.classList.toggle('dark', dark)
      setIsDark(dark)
    }
    apply()
    if (data.settings.theme !== 'system') return
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [data.settings.theme, setIsDark])

  // Overlay bridge: saat modal terbuka, sembunyikan WebContentsView + ambil snapshot blur.
  const overlayOpen = modal !== null
  useEffect(() => {
    let cancelled = false
    if (overlayOpen) {
      void window.akunMuse.view
        .setOverlayMode(true)
        .then((res) => {
          if (!cancelled) setOverlaySnapshot(res.snapshotDataUrl ?? null)
        })
        .catch(() => undefined)
    } else {
      setOverlaySnapshot(null)
      void window.akunMuse.view.setOverlayMode(false).catch(() => undefined)
    }
    return () => {
      cancelled = true
    }
  }, [overlayOpen, setOverlaySnapshot])

  const activeProfile = data.profiles.find((p) => p.id === activeProfileId) ?? null
  const activeRuntime = activeProfileId ? runtime[activeProfileId] : undefined
  const isCrashed = activeRuntime?.state === 'crashed'

  return (
    <div className="flex h-full w-full overflow-hidden" style={{ background: 'var(--bg)', color: 'var(--text)' }}>
      <Sidebar />

      <main className="flex min-w-0 flex-1 flex-col">
        <TopControlStrip />

        <div ref={viewportRef} id="muse-viewport" className="relative min-h-0 flex-1 overflow-hidden" style={{ background: 'var(--bg)' }}>
          {/* Latar belakang saat modal terbuka: snapshot halaman yang di-blur */}
          {overlayOpen && overlaySnapshot && (
            <img
              src={overlaySnapshot}
              alt=""
              className="pointer-events-none absolute inset-0 h-full w-full object-cover"
              style={{ filter: 'blur(10px) saturate(0.9)', transform: 'scale(1.04)' }}
            />
          )}

          {!activeProfile && <EmptyState />}

          {activeProfile && isCrashed && <CrashRecoveryOverlay />}

          {activeProfile && !isCrashed && (!activeRuntime || activeRuntime.state === 'sleeping') && (
            <SleepingState
              profile={activeProfile}
              onWake={() => void activateProfile(activeProfile.id)}
            />
          )}
        </div>
      </main>

      {/* Modal & menu konteks */}
      {modal?.type === 'profile' && modal.mode === 'create' && (
        <ProfileModal mode="create" folderId={modal.folderId} onClose={() => setModal(null)} />
      )}
      {modal?.type === 'profile' && modal.mode === 'edit' && (
        <ProfileModal mode="edit" profileId={modal.profileId} onClose={() => setModal(null)} />
      )}
      {modal?.type === 'folder' && modal.mode === 'create' && <FolderModal mode="create" onClose={() => setModal(null)} />}
      {modal?.type === 'folder' && modal.mode === 'edit' && (
        <FolderModal mode="edit" folderId={modal.folderId} onClose={() => setModal(null)} />
      )}
      {modal?.type === 'settings' && <SettingsModal onClose={() => setModal(null)} />}
      {modal?.type === 'confirm-delete-profile' && (
        <ConfirmDeleteProfileModal profileId={modal.profileId} onClose={() => setModal(null)} />
      )}
      {modal?.type === 'confirm-delete-folder' && (
        <ConfirmDeleteFolderModal folderId={modal.folderId} onClose={() => setModal(null)} />
      )}

      {!ready && (
        <div className="ambient-stage fixed inset-0 z-[70] flex flex-col items-center justify-center gap-3.5">
          <BrandMark size={48} className="animate-pulse-dot" />
          <span className="text-[13px] font-medium" style={{ color: 'var(--text-muted)' }}>
            Memuat Akun Muse…
          </span>
        </div>
      )}
    </div>
  )
}
