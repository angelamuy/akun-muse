import { create } from 'zustand'
import { buildCapabilityMatrix } from '../../../shared/capabilities'
import { APP_VERSION, DISK_RECOVER_BYTES, DISK_WARN_BYTES } from '../../../shared/constants'
import { createDefaultSettings } from '../../../shared/schemas'
import type {
  AppScreen,
  AppSettings,
  DashboardFilter,
  ExitRiskItem,
  NavigateAction,
  ProfileRuntimeStatus,
  QuotaType,
  ResourceMetrics,
  UiCommand,
  WorkspaceSnapshot
} from '../../../shared/types'

export type ModalState =
  | { type: 'profile'; mode: 'create' }
  | { type: 'profile'; mode: 'edit'; profileId: string }
  | { type: 'delete-profile'; profileId: string }
  | { type: 'record-observation'; profileId: string; quotaType: QuotaType }
  | { type: 'start-job'; profileId: string }
  | { type: 'ambiguous-job'; jobId: string }
  | { type: 'continue-context'; sourceProfileId: string }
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
  isPreviewRelease: true,
  settings: createDefaultSettings(),
  profiles: [],
  observations: [],
  transitions: [],
  jobs: [],
  drafts: [],
  media: [],
  activities: [],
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
  capabilities: buildCapabilityMatrix(),
  recovery: {
    dbCorrupted: false,
    corruptReason: null,
    hadUncleanShutdown: false,
    uncertainJobsCount: 0,
    interruptedDownloadsCount: 0,
    loginRequiredCount: 0,
    lastVerifiedBackup: null
  },
  storage: {
    dataRoot: '',
    dbPath: '',
    mediaDir: '',
    backupsDir: '',
    logsDir: '',
    diskFreeBytes: null,
    diskWarnBytes: DISK_WARN_BYTES,
    diskRecoverBytes: DISK_RECOVER_BYTES
  }
}

interface AppState {
  ready: boolean
  snap: WorkspaceSnapshot
  screen: AppScreen
  selectedProfileId: string | null
  activityTab: 'jobs' | 'results' | 'drafts' | 'notifications'
  dashboardFilter: DashboardFilter
  searchQuery: string
  searchFocusTick: number
  modal: ModalState
  toast: ToastState | null
  isDark: boolean
  deferredNotice: { profileId: string; reason: string } | null

  init: () => Promise<void>
  refresh: () => Promise<void>
  navigate: (screen: AppScreen, opts?: { profileId?: string; tab?: AppState['activityTab']; openMuse?: boolean; targetUrl?: string }) => Promise<void>
  openProfileInMuse: (profileId: string, targetUrl?: string) => Promise<void>
  setDashboardFilter: (filter: DashboardFilter) => void
  setSearchQuery: (q: string) => void
  triggerSearchFocus: () => void
  setActivityTab: (tab: AppState['activityTab']) => void
  setModal: (modal: ModalState) => void
  clearDeferredNotice: () => void
  showToast: (message: string, tone?: ToastState['tone']) => void
  setIsDark: (dark: boolean) => void
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>
  cycleProfile: (dir: 1 | -1) => void
}

let listenersBound = false
let toastSeq = 0
let toastTimer: ReturnType<typeof setTimeout> | null = null

const api = (): typeof window.akunMuse => window.akunMuse

export function errorMessage(err: unknown): string {
  if (err instanceof Error) {
    const m = err.message.match(/Error: (.*)$/)
    return m ? m[1] : err.message
  }
  return String(err)
}

function handleUiCommand(cmd: UiCommand, get: () => AppState): void {
  const s = get()
  switch (cmd.type) {
    case 'navigate':
      void s.navigate(cmd.screen, {
        profileId: cmd.profileId,
        tab: cmd.focusTab as AppState['activityTab'] | undefined,
        openMuse: cmd.screen === 'muse'
      })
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
    case 'open-record-observation':
      s.setModal({ type: 'record-observation', profileId: cmd.profileId, quotaType: cmd.quotaType })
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
    case 'shortcut-search':
      if (s.modal !== null) return
      s.triggerSearchFocus()
      break
    case 'shortcut-cycle-profile':
      if (s.modal !== null) return
      s.cycleProfile(cmd.direction)
      break
    case 'page-deferred':
      useAppStore.setState({ deferredNotice: { profileId: cmd.profileId, reason: cmd.reason } })
      break
  }
}

export const useAppStore = create<AppState>((set, get) => ({
  ready: false,
  snap: EMPTY_SNAPSHOT,
  screen: 'dashboard',
  selectedProfileId: null,
  activityTab: 'jobs',
  dashboardFilter: 'all',
  searchQuery: '',
  searchFocusTick: 0,
  modal: null,
  toast: null,
  isDark: false,
  deferredNotice: null,

  init: async () => {
    if (!listenersBound) {
      listenersBound = true
      api().events.onSnapshotChanged(() => {
        void get().refresh()
      })
      api().events.onRuntimeUpdate(({ profileId, status }: { profileId: string; status: ProfileRuntimeStatus }) => {
        set((s) => ({
          snap: {
            ...s.snap,
            runtime: { ...s.snap.runtime, [profileId]: status }
          }
        }))
      })
      api().events.onMetricsUpdate((metrics: ResourceMetrics) => {
        set((s) => ({ snap: { ...s.snap, metrics } }))
      })
      api().events.onUiCommand((cmd) => {
        handleUiCommand(cmd, get)
      })
    }
    const snap = await api().workspace.getSnapshot()
    set({ ready: true, snap })
  },

  refresh: async () => {
    try {
      const snap = await api().workspace.getSnapshot()
      set((s) => {
        const stillExists =
          s.selectedProfileId !== null && snap.profiles.some((p) => p.id === s.selectedProfileId)
        return {
          snap,
          selectedProfileId: stillExists ? s.selectedProfileId : null,
          screen: !stillExists && (s.screen === 'muse' || s.screen === 'profile-detail') ? 'dashboard' : s.screen
        }
      })
    } catch {
      // ignore transient errors
    }
  },

  navigate: async (screen, opts) => {
    if (screen === 'muse' && opts?.profileId) {
      await get().openProfileInMuse(opts.profileId, opts.targetUrl)
      return
    }
    // HB-01: Saat meninggalkan halaman Muse menuju Dashboard / layar lain, sembunyikan dan evaluasi hibernasi aman!
    if (get().screen === 'muse' && screen !== 'muse') {
      await api().view.hideActive().catch(() => undefined)
    }
    set((s) => ({
      screen,
      selectedProfileId: opts?.profileId ?? s.selectedProfileId,
      activityTab: opts?.tab ?? s.activityTab,
      deferredNotice: null
    }))
  },

  openProfileInMuse: async (profileId, targetUrl) => {
    const res = await api().view.openProfile(profileId, targetUrl ? { targetUrl } : undefined)
    if (res.deferred) {
      set({ deferredNotice: { profileId, reason: res.reason ?? 'Sumber daya sistem sedang terbatas.' } })
      get().showToast(res.reason ?? 'Pembukaan halaman tambahan ditunda untuk melindungi pekerjaan.', 'info')
      return
    }
    if (res.opened) {
      set({ screen: 'muse', selectedProfileId: profileId, deferredNotice: null })
    }
  },

  setDashboardFilter: (dashboardFilter) => set({ dashboardFilter }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  triggerSearchFocus: () => {
    if (get().screen !== 'dashboard') {
      void get().navigate('dashboard')
    }
    set((s) => ({ searchFocusTick: s.searchFocusTick + 1 }))
  },
  setActivityTab: (activityTab) => set({ activityTab }),
  setModal: (modal) => set({ modal }),
  clearDeferredNotice: () => set({ deferredNotice: null }),
  showToast: (message, tone = 'info') => {
    if (toastTimer) clearTimeout(toastTimer)
    const id = ++toastSeq
    set({ toast: { id, message, tone } })
    toastTimer = setTimeout(() => {
      if (get().toast?.id === id) set({ toast: null })
    }, 3600)
  },
  setIsDark: (isDark) => set({ isDark }),

  updateSettings: async (patch) => {
    const next = await api().workspace.updateSettings(patch)
    set((s) => ({ snap: { ...s.snap, settings: next } }))
  },

  cycleProfile: (dir) => {
    const { snap, selectedProfileId, screen } = get()
    if (snap.profiles.length === 0) return
    const idx = snap.profiles.findIndex((p) => p.id === selectedProfileId)
    const nextIdx = idx < 0 ? 0 : (idx + dir + snap.profiles.length) % snap.profiles.length
    const target = snap.profiles[nextIdx]
    if (screen === 'muse') void get().openProfileInMuse(target.id)
    else set({ selectedProfileId: target.id, screen: 'profile-detail' })
  }
}))
