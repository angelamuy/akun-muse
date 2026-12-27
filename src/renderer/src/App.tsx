import { useEffect, useRef } from 'react'
import { Sidebar } from './components/Sidebar'
import { TopControlStrip } from './components/TopControlStrip'
import { EmptyState } from './components/EmptyState'
import { CrashRecoveryOverlay } from './components/CrashRecoveryOverlay'
import { ProfileModal } from './components/ProfileModal'
import { FolderModal } from './components/FolderModal'
import { SettingsModal } from './components/SettingsModal'
import { ConfirmDeleteFolderModal, ConfirmDeleteProfileModal } from './components/ConfirmModals'
import { ContextMenu } from './components/ContextMenu'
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
  const modal = useAppStore((s) => s.modal)
  const setModal = useAppStore((s) => s.setModal)
  const toast = useAppStore((s) => s.toast)
  const overlaySnapshot = useAppStore((s) => s.overlaySnapshot)
  const setOverlaySnapshot = useAppStore((s) => s.setOverlaySnapshot)
  const setOverlayActive = useAppStore((s) => s.setOverlayActive)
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
      setOverlayActive(true)
      void window.akunMuse.view
        .setOverlayMode(true)
        .then((res) => {
          if (!cancelled) setOverlaySnapshot(res.snapshotDataUrl ?? null)
        })
        .catch(() => undefined)
    } else {
      setOverlaySnapshot(null)
      setOverlayActive(false)
      void window.akunMuse.view.setOverlayMode(false).catch(() => undefined)
    }
    return () => {
      cancelled = true
    }
  }, [overlayOpen, setOverlayActive, setOverlaySnapshot])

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

          {activeProfile && !isCrashed && activeRuntime?.state === 'sleeping' && (
            <div className="flex h-full items-center justify-center">
              <div className="flex flex-col items-center gap-2 text-center">
                <span className="text-[13px] font-medium" style={{ color: 'var(--text)' }}>
                  Akun “{activeProfile.name}” sedang tidur
                </span>
                <span className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                  Membangunkan sesi…
                </span>
              </div>
            </div>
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

      <ContextMenu />

      {/* Toast */}
      {toast && (
        <div
          key={toast.id}
          className="fixed bottom-5 left-1/2 z-[60] -translate-x-1/2 rounded-xl border px-4 py-2 text-[12.5px] font-medium shadow-lg animate-pop-in"
          style={{
            background: 'var(--bg)',
            borderColor: 'var(--border)',
            color: toast.tone === 'error' ? 'var(--danger)' : toast.tone === 'success' ? 'var(--online)' : 'var(--text)'
          }}
        >
          {toast.message}
        </div>
      )}

      {!ready && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center" style={{ background: 'var(--bg)', color: 'var(--text-muted)' }}>
          Memuat Akun Muse…
        </div>
      )}
    </div>
  )
}
