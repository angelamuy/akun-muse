import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import {
  IPC,
  type AkunMuseAPI,
  type AppDraft,
  type AppSettings,
  type AuthState,
  type BackupRecord,
  type ContextContinuationPreview,
  type CreateProfileInput,
  type DiagnosticPreview,
  type DownloadState,
  type MediaItem,
  type NavigateAction,
  type OpenProfileResult,
  type ProfileRecord,
  type ProfileRuntimeStatus,
  type ProfileUpdatePatch,
  type QuotaObservation,
  type RecordObservationInput,
  type RecoveryInfo,
  type ResourceMetrics,
  type SaveDraftInput,
  type StartJobInput,
  type StatsQuery,
  type StatsRow,
  type UiCommand,
  type VideoJob,
  type WorkspaceSnapshot
} from '../shared/types'

function subscribe<T>(channel: string, cb: (payload: T) => void): () => void {
  const listener = (_event: IpcRendererEvent, payload: T): void => cb(payload)
  ipcRenderer.on(channel, listener)
  return () => {
    ipcRenderer.removeListener(channel, listener)
  }
}

const api: AkunMuseAPI = {
  workspace: {
    getSnapshot: () => ipcRenderer.invoke(IPC.workspaceGetSnapshot) as Promise<WorkspaceSnapshot>,
    updateSettings: (patch: Partial<AppSettings>) =>
      ipcRenderer.invoke(IPC.workspaceUpdateSettings, patch) as Promise<AppSettings>,
    getStats: (query: StatsQuery) => ipcRenderer.invoke(IPC.workspaceGetStats, query) as Promise<StatsRow[]>,
    openFolder: (kind, targetPath) =>
      ipcRenderer.invoke(IPC.workspaceOpenFolder, kind, targetPath) as Promise<void>,
    checkForUpdates: () =>
      ipcRenderer.invoke(IPC.workspaceCheckUpdates) as Promise<{
        available: boolean
        currentVersion: string
        message: string
      }>,
    refreshRecovery: () => ipcRenderer.invoke(IPC.workspaceRefreshRecovery) as Promise<RecoveryInfo>
  },
  profiles: {
    create: (input: CreateProfileInput) => ipcRenderer.invoke(IPC.profilesCreate, input) as Promise<ProfileRecord>,
    update: (id: string, patch: ProfileUpdatePatch) =>
      ipcRenderer.invoke(IPC.profilesUpdate, id, patch) as Promise<ProfileRecord>,
    logout: (id: string) => ipcRenderer.invoke(IPC.profilesLogout, id) as Promise<void>,
    setAuthState: (id: string, state: AuthState) =>
      ipcRenderer.invoke(IPC.profilesSetAuthState, id, state) as Promise<void>,
    delete: (id: string, opts) =>
      ipcRenderer.invoke(IPC.profilesDelete, id, opts) as Promise<{ ok: boolean; blockedReasons?: string[] }>,
    clearCacheOnly: (id: string) => ipcRenderer.invoke(IPC.profilesClearCacheOnly, id) as Promise<void>,
    showContextMenu: (id: string) => ipcRenderer.invoke(IPC.profilesShowContextMenu, id) as Promise<void>
  },
  quota: {
    recordObservation: (input: RecordObservationInput) =>
      ipcRenderer.invoke(IPC.quotaRecord, input) as Promise<QuotaObservation>,
    getProfileObservations: (profileId: string) =>
      ipcRenderer.invoke(IPC.quotaGetProfile, profileId) as Promise<{
        observations: QuotaObservation[]
        transitions: []
      }>
  },
  jobs: {
    startManaged: (input: StartJobInput) =>
      ipcRenderer.invoke(IPC.jobsStartManaged, input) as Promise<{
        ok: boolean
        job?: VideoJob
        blockedBy?: VideoJob
        reason?: string
      }>,
    updateStatus: (jobId, patch) =>
      ipcRenderer.invoke(IPC.jobsUpdateStatus, jobId, patch) as Promise<VideoJob>,
    closeAmbiguousAndPrepareNew: (jobId: string) =>
      ipcRenderer.invoke(IPC.jobsCloseAmbiguous, jobId) as Promise<VideoJob>,
    markDownloadState: (jobId: string, downloadState: DownloadState, mediaId?: string | null) =>
      ipcRenderer.invoke(IPC.jobsMarkDownload, jobId, downloadState, mediaId) as Promise<VideoJob>
  },
  drafts: {
    save: (input: SaveDraftInput) => ipcRenderer.invoke(IPC.draftsSave, input) as Promise<AppDraft>,
    delete: (id: string) => ipcRenderer.invoke(IPC.draftsDelete, id) as Promise<void>,
    previewContext: (input) =>
      ipcRenderer.invoke(IPC.draftsPreviewContext, input) as Promise<ContextContinuationPreview>
  },
  media: {
    importFiles: (profileId: string | null) =>
      ipcRenderer.invoke(IPC.mediaImportFiles, profileId) as Promise<{
        imported: MediaItem[]
        skipped: Array<{ name: string; reason: string }>
      }>,
    relink: (mediaId: string) => ipcRenderer.invoke(IPC.mediaRelink, mediaId) as Promise<MediaItem | null>,
    delete: (mediaId: string) => ipcRenderer.invoke(IPC.mediaDelete, mediaId) as Promise<void>,
    copyPath: (mediaId: string) => ipcRenderer.invoke(IPC.mediaCopyPath, mediaId) as Promise<string>
  },
  activities: {
    markResolved: (id: string) => ipcRenderer.invoke(IPC.activitiesResolve, id) as Promise<void>,
    clearClosed: () => ipcRenderer.invoke(IPC.activitiesClearClosed) as Promise<void>
  },
  backup: {
    createManual: (opts) => ipcRenderer.invoke(IPC.backupCreateManual, opts) as Promise<BackupRecord>,
    restore: (backupId, opts) =>
      ipcRenderer.invoke(IPC.backupRestore, backupId, opts) as Promise<{ ok: boolean; message: string }>,
    exportEncryptedDialog: (opts) =>
      ipcRenderer.invoke(IPC.backupExportEncrypted, opts) as Promise<{
        ok: boolean
        filePath?: string
        message: string
      }>
  },
  diagnostics: {
    previewLogs: () => ipcRenderer.invoke(IPC.diagnosticsPreview) as Promise<DiagnosticPreview>,
    exportLogs: () => ipcRenderer.invoke(IPC.diagnosticsExport) as Promise<{ ok: boolean; filePath?: string }>
  },
  view: {
    openProfile: (profileId: string, opts?: { targetUrl?: string }) =>
      ipcRenderer.invoke(IPC.viewOpenProfile, profileId, opts) as Promise<OpenProfileResult>,
    hideActive: () => ipcRenderer.invoke(IPC.viewHideActive) as Promise<void>,
    syncBounds: (bounds) => ipcRenderer.invoke(IPC.viewSyncBounds, bounds) as Promise<void>,
    setOverlayHidden: (hidden: boolean) => ipcRenderer.invoke(IPC.viewSetOverlayHidden, hidden) as Promise<void>,
    navigate: (action: NavigateAction, force?: boolean) =>
      ipcRenderer.invoke(IPC.viewNavigate, action, force) as Promise<{
        ok: boolean
        needsConfirm?: boolean
        reasons?: string[]
      }>,
    setZoom: (zoomFactor: number) => ipcRenderer.invoke(IPC.viewSetZoom, zoomFactor) as Promise<void>,
    setKeepAwake: (profileId: string, enabled: boolean) =>
      ipcRenderer.invoke(IPC.viewSetKeepAwake, profileId, enabled) as Promise<void>,
    setDirtyPrompt: (profileId: string, dirty: boolean) =>
      ipcRenderer.invoke(IPC.viewSetDirtyPrompt, profileId, dirty) as Promise<void>,
    hibernateIfSafe: (profileId: string) =>
      ipcRenderer.invoke(IPC.viewHibernateIfSafe, profileId) as Promise<{ released: boolean; reasons: string[] }>
  },
  window: {
    confirmExit: (action: 'cancel' | 'minimize' | 'quit') =>
      ipcRenderer.invoke(IPC.windowConfirmExit, action) as Promise<void>
  },
  events: {
    onSnapshotChanged: (cb: () => void) => subscribe(IPC.eventSnapshotChanged, () => cb()),
    onRuntimeUpdate: (cb: (payload: { profileId: string; status: ProfileRuntimeStatus }) => void) =>
      subscribe(IPC.eventRuntimeUpdate, cb),
    onMetricsUpdate: (cb: (metrics: ResourceMetrics) => void) => subscribe(IPC.eventMetricsUpdate, cb),
    onUiCommand: (cb: (cmd: UiCommand) => void) => subscribe(IPC.eventUiCommand, cb)
  }
}

contextBridge.exposeInMainWorld('akunMuse', api)
