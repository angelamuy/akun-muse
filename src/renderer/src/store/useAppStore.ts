import { create } from 'zustand'
import { APP_VERSION } from '../../../shared/constants'
import { createDefaultSettings } from '../../../shared/schemas'
import type {
  AppScreen,
  AppSettings,
  ExitRiskItem,
  NavigateAction,
  ProfileRuntimeStatus,
  ResourceMetrics,
  UiCommand,
  WorkspaceSnapshot
} from '../../../shared/types'

export type ModalState =
  | { type: 'profile'; mode: 'create' }
  | { type: 'profile'; mode: 'edit'; profileId: string }
  | { type: 'delete-profile'; profileId: string }
  | { type: 'backup-restore'; backupId?: string }
  | { type: 'exit-confirm'; risks: ExitRiskItem[] }
  | { type: 'reload-confirm'; profileId: string; action: NavigateAction; reasons: string[] }
  | null

export interface ToastState {
  id: number
  message: string
  tone: 'info' | 'success' | 'error'
}

const EMPTY_SNAPSHOT: WorkspaceSnapshot = {
  appVersion: APP_VERSION,
  settings: createDefaultSettings(),
  profiles: [],
  projects: [],
  shots: [],
  media: [],
  backups: [],
  runtime: {},
  metrics: {
    pressure: 'normal',
    systemFreeRamGiB: 0,
    systemTotalRamGiB: 0,
    systemCpuPct: 0,
    appRamMB: 0,
    appCpuPct: 0,
    diskFreeBytes: null,
    diskWarningActive: false,
    online: true,
    sampledAtUtc: Date.now(),
    estimatedPageCostMB: 220,
    livePageCount: 0,
    protectedPageCount: 0
  },
  recovery: {
    dbCorrupted: false,
    corruptReason: null,
    lastVerifiedBackup: null
  },
  storage: {
    dataRoot: '',
    dbPath: '',
    mediaDir: '',
    backupsDir: '',
    logsDir: '',
    diskFreeBytes: null
  }
}

interface AppState {
  ready: boolean
  snap: WorkspaceSnapshot
  screen: AppScreen
  selectedProfileId: string | null
  selectedProjectId: string | null
  selectedShotId: string | null
  modal: ModalState
  toast: ToastState | null
  isDark: boolean

  init: () => Promise<void>
  refreshSnapshot: () => Promise<void>
  navigate: (screen: AppScreen, opts?: { profileId?: string; shotId?: string; targetUrl?: string }) => Promise<void>
  setSelectedProject: (projectId: string | null) => void
  setSelectedShot: (shotId: string | null) => void
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>
  setModal: (modal: ModalState) => void
  showToast: (message: string, tone?: ToastState['tone']) => void
  setIsDark: (dark: boolean) => void
  cycleProfile: (direction: 1 | -1) => void
}

let toastTimer: ReturnType<typeof setTimeout> | null = null
let unsubs: Array<() => void> = []

function reconcileSelection(
  snap: WorkspaceSnapshot,
  prevProjectId: string | null,
  prevShotId: string | null,
  prevProfileId: string | null
): { projectId: string | null; shotId: string | null; profileId: string | null } {
  const projectId =
    prevProjectId && snap.projects.some((p) => p.id === prevProjectId)
      ? prevProjectId
      : (snap.projects[0]?.id ?? null)

  const projectShots = projectId ? snap.shots.filter((s) => s.projectId === projectId) : []
  const shotId =
    prevShotId && projectShots.some((s) => s.id === prevShotId)
      ? prevShotId
      : (projectShots[0]?.id ?? null)

  const profileId =
    prevProfileId && snap.profiles.some((p) => p.id === prevProfileId)
      ? prevProfileId
      : (snap.profiles[0]?.id ?? null)

  return { projectId, shotId, profileId }
}

function handleUiCommand(cmd: UiCommand): void {
  const s = useAppStore.getState()
  switch (cmd.type) {
    case 'navigate':
      if (cmd.shotId) {
        const shot = s.snap.shots.find((x) => x.id === cmd.shotId)
        if (shot) useAppStore.setState({ selectedProjectId: shot.projectId, selectedShotId: shot.id })
      }
      void s.navigate(cmd.screen, { profileId: cmd.profileId, shotId: cmd.shotId })
      break
    case 'open-profile-modal':
      s.setModal(
        cmd.mode === 'create'
          ? { type: 'profile', mode: 'create' }
          : { type: 'profile', mode: 'edit', profileId: cmd.profileId }
      )
      break
    case 'open-delete-profile':
      s.setModal({ type: 'delete-profile', profileId: cmd.profileId })
      break
    case 'open-exit-confirm':
      s.setModal({ type: 'exit-confirm', risks: cmd.risks })
      break
    case 'open-reload-confirm':
      s.setModal({ type: 'reload-confirm', profileId: cmd.profileId, action: cmd.action, reasons: cmd.reasons })
      break
    case 'toast':
      s.showToast(cmd.message, cmd.tone)
      break
    case 'shortcut-cycle-profile':
      if (s.modal !== null) return
      s.cycleProfile(cmd.direction)
      break
    case 'page-deferred':
      s.showToast(cmd.reason, 'error')
      break
  }
}

export const useAppStore = create<AppState>((set, get) => ({
  ready: false,
  snap: EMPTY_SNAPSHOT,
  screen: 'studio',
  selectedProfileId: null,
  selectedProjectId: null,
  selectedShotId: null,
  modal: null,
  toast: null,
  isDark: true,

  init: async () => {
    for (const u of unsubs) u()
    unsubs = []

    const snap = await window.akunMuse.workspace.getSnapshot()
    const sel = reconcileSelection(snap, null, null, null)
    set({
      snap,
      ready: true,
      selectedProjectId: sel.projectId,
      selectedShotId: sel.shotId,
      selectedProfileId: sel.profileId
    })

    unsubs.push(
      window.akunMuse.events.onSnapshotChanged(() => {
        void get().refreshSnapshot()
      }),
      window.akunMuse.events.onRuntimeUpdate(({ profileId, status }: { profileId: string; status: ProfileRuntimeStatus }) => {
        set((st) => ({
          snap: {
            ...st.snap,
            runtime: { ...st.snap.runtime, [profileId]: status }
          }
        }))
      }),
      window.akunMuse.events.onMetricsUpdate((metrics: ResourceMetrics) => {
        set((st) => ({ snap: { ...st.snap, metrics } }))
      }),
      window.akunMuse.events.onUiCommand(handleUiCommand)
    )
  },

  refreshSnapshot: async () => {
    const snap = await window.akunMuse.workspace.getSnapshot()
    set((st) => {
      const sel = reconcileSelection(snap, st.selectedProjectId, st.selectedShotId, st.selectedProfileId)
      return {
        snap,
        selectedProjectId: sel.projectId,
        selectedShotId: sel.shotId,
        selectedProfileId: sel.profileId
      }
    })
  },

  navigate: async (screen, opts) => {
    const st = get()
    const profileId = opts?.profileId ?? st.selectedProfileId ?? st.snap.profiles[0]?.id ?? null

    if (opts?.shotId) {
      const shot = st.snap.shots.find((s) => s.id === opts.shotId)
      if (shot) set({ selectedProjectId: shot.projectId, selectedShotId: shot.id })
    }

    if (screen === 'muse' && profileId) {
      const res = await window.akunMuse.view.openProfile(profileId, { targetUrl: opts?.targetUrl })
      if (!res.opened && res.deferred) {
        st.showToast(res.reason ?? 'Halaman Muse ditunda karena RAM terbatas.', 'error')
        return
      }
      set({ screen: 'muse', selectedProfileId: profileId })
      return
    }

    await window.akunMuse.view.hideActive().catch(() => undefined)
    set({
      screen,
      selectedProfileId: profileId
    })
  },

  setSelectedProject: (projectId) => {
    const st = get()
    const firstShot = projectId ? st.snap.shots.find((s) => s.projectId === projectId) : undefined
    set({ selectedProjectId: projectId, selectedShotId: firstShot?.id ?? null })
  },

  setSelectedShot: (shotId) => {
    const st = get()
    const shot = shotId ? st.snap.shots.find((s) => s.id === shotId) : undefined
    if (shot) {
      set({ selectedProjectId: shot.projectId, selectedShotId: shot.id })
    } else {
      set({ selectedShotId: null })
    }
  },

  updateSettings: async (patch) => {
    const next = await window.akunMuse.workspace.updateSettings(patch)
    set((st) => ({ snap: { ...st.snap, settings: next } }))
  },

  setModal: (modal) => set({ modal }),

  showToast: (message, tone = 'info') => {
    if (toastTimer) clearTimeout(toastTimer)
    const id = Date.now()
    set({ toast: { id, message, tone } })
    toastTimer = setTimeout(() => {
      if (get().toast?.id === id) set({ toast: null })
    }, 3800)
  },

  setIsDark: (isDark) => set({ isDark }),

  cycleProfile: (direction) => {
    const st = get()
    const list = st.snap.profiles
    if (list.length === 0) return
    const idx = st.selectedProfileId ? list.findIndex((p) => p.id === st.selectedProfileId) : -1
    const nextIdx = idx < 0 ? 0 : (idx + direction + list.length) % list.length
    void st.navigate('muse', { profileId: list[nextIdx].id })
  }
}))

export function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
  return String(err)
}
