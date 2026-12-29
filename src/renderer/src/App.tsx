import { useEffect, useRef } from 'react'
import { AlertCircle, CheckCircle2, Info } from 'lucide-react'
import { BrandMark } from './components/BrandMark'
import { CrashRecoveryOverlay } from './components/CrashRecoveryOverlay'
import { DbRecoveryScreen } from './components/DbRecoveryScreen'
import {
  BackupRestoreModal,
  DeleteProfileModal,
  ExitConfirmModal,
  ProfileModal,
  ReloadRiskModal
} from './components/modals'
import { Sidebar } from './components/Sidebar'
import { StudioAssistDock } from './components/StudioAssistDock'
import { TopControlStrip } from './components/TopControlStrip'
import { useShortcuts } from './hooks/useShortcuts'
import { useViewportSync } from './hooks/useViewportSync'
import { useAppStore } from './store/useAppStore'
import { AccountsSystemView } from './views/AccountsSystemView'
import { GuidedWorkflowView } from './views/GuidedWorkflowView'
import { PackagesVaultView } from './views/PackagesVaultView'

function resolveSystemDark(): boolean {
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

export default function App(): React.JSX.Element {
  const ready = useAppStore((s) => s.ready)
  const init = useAppStore((s) => s.init)
  const snap = useAppStore((s) => s.snap)
  const screen = useAppStore((s) => s.screen)
  const selectedProfileId = useAppStore((s) => s.selectedProfileId)
  const modal = useAppStore((s) => s.modal)
  const setModal = useAppStore((s) => s.setModal)
  const toast = useAppStore((s) => s.toast)
  const setIsDark = useAppStore((s) => s.setIsDark)

  const viewportRef = useRef<HTMLDivElement | null>(null)
  const isMuseScreen = screen === 'muse'
  useViewportSync(viewportRef, isMuseScreen)
  useShortcuts()

  useEffect(() => {
    void init().catch((err) => console.error('Gagal memuat Akun Muse:', err))
  }, [init])

  useEffect(() => {
    const apply = (): void => {
      const mode = snap.settings.theme
      const dark = mode === 'dark' || (mode === 'system' && resolveSystemDark())
      document.documentElement.classList.toggle('dark', dark)
      setIsDark(dark)
    }
    apply()
    if (snap.settings.theme !== 'system') return
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [snap.settings.theme, setIsDark])

  useEffect(() => {
    document.documentElement.classList.toggle('eco-mode', snap.settings.performanceMode === 'eco')
  }, [snap.settings.performanceMode])

  useEffect(() => {
    void window.akunMuse.view.setOverlayHidden(modal !== null).catch(() => undefined)
  }, [modal])

  if (!ready) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-3" style={{ background: 'var(--bg)', color: 'var(--text-muted)' }}>
        <BrandMark size={48} />
        <span className="text-[13px] font-medium">Memuat Alur Produksi…</span>
      </div>
    )
  }

  if (snap.recovery.dbCorrupted) {
    return <DbRecoveryScreen recovery={snap.recovery} />
  }

  const activeRt = selectedProfileId ? snap.runtime[selectedProfileId] : undefined
  const isCrashed = isMuseScreen && activeRt?.pageState === 'crashed'

  return (
    <div className="flex h-full w-full overflow-hidden" style={{ background: 'var(--bg)', color: 'var(--text)' }}>
      <Sidebar />

      <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="flex h-8 shrink-0 items-center justify-center gap-2 border-b px-4 text-[12px] font-medium"
            style={{
              background:
                toast.tone === 'error'
                  ? 'var(--danger-soft)'
                  : toast.tone === 'success'
                    ? 'var(--online-soft)'
                    : 'var(--accent-soft)',
              borderColor: 'var(--border)',
              color:
                toast.tone === 'error'
                  ? 'var(--danger)'
                  : toast.tone === 'success'
                    ? 'var(--online)'
                    : 'var(--accent)'
            }}
          >
            {toast.tone === 'success' ? (
              <CheckCircle2 size={14} />
            ) : toast.tone === 'error' ? (
              <AlertCircle size={14} />
            ) : (
              <Info size={14} />
            )}
            <span className="truncate">{toast.message}</span>
          </div>
        )}

        {screen === 'workflow' && <GuidedWorkflowView />}
        {screen === 'packages' && <PackagesVaultView />}
        {screen === 'accounts' && <AccountsSystemView />}

        {isMuseScreen && (
          <div className="flex min-h-0 flex-1 flex-col">
            <TopControlStrip />
            <div className="flex min-h-0 flex-1 overflow-hidden">
              {snap.settings.assistDockOpen && <StudioAssistDock />}
              <div
                ref={viewportRef}
                id="muse-viewport"
                className="relative min-h-0 flex-1 overflow-hidden"
                style={{ background: 'var(--bg)' }}
              >
                {isCrashed && <CrashRecoveryOverlay />}
              </div>
            </div>
          </div>
        )}
      </main>

      {modal?.type === 'profile' && modal.mode === 'create' && (
        <ProfileModal mode="create" onClose={() => setModal(null)} />
      )}
      {modal?.type === 'profile' && modal.mode === 'edit' && (
        <ProfileModal mode="edit" profileId={modal.profileId} onClose={() => setModal(null)} />
      )}
      {modal?.type === 'delete-profile' && (
        <DeleteProfileModal profileId={modal.profileId} onClose={() => setModal(null)} />
      )}
      {modal?.type === 'backup-restore' && <BackupRestoreModal onClose={() => setModal(null)} />}
      {modal?.type === 'exit-confirm' && <ExitConfirmModal risks={modal.risks} onClose={() => setModal(null)} />}
      {modal?.type === 'reload-confirm' && (
        <ReloadRiskModal action={modal.action} reasons={modal.reasons} onClose={() => setModal(null)} />
      )}
    </div>
  )
}
