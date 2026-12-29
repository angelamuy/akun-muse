import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import {
  IPC,
  type AkunMuseAPI,
  type AppSettings,
  type AuthState,
  type BackupRecord,
  type CreateProfileInput,
  type MediaItem,
  type NavigateAction,
  type OpenProfileResult,
  type ProfileRecord,
  type ProfileRuntimeStatus,
  type ProfileUpdatePatch,
  type ResourceMetrics,
  type StudioProject,
  type StudioShot,
  type UiCommand,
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
    pickMediaFolder: () => ipcRenderer.invoke(IPC.workspacePickMediaFolder) as Promise<string | null>,
    openFolder: (kind, targetPath) =>
      ipcRenderer.invoke(IPC.workspaceOpenFolder, kind, targetPath) as Promise<void>,
    revealFile: (mediaId: string) => ipcRenderer.invoke(IPC.workspaceRevealFile, mediaId) as Promise<void>,
    copyText: (text: string) => ipcRenderer.invoke(IPC.workspaceCopyText, text) as Promise<void>
  },
  profiles: {
    create: (input: CreateProfileInput) => ipcRenderer.invoke(IPC.profilesCreate, input) as Promise<ProfileRecord>,
    update: (id: string, patch: ProfileUpdatePatch) =>
      ipcRenderer.invoke(IPC.profilesUpdate, id, patch) as Promise<ProfileRecord>,
    setAuthState: (id: string, state: AuthState) =>
      ipcRenderer.invoke(IPC.profilesSetAuthState, id, state) as Promise<void>,
    setCooldown: (id: string, cooldownUntilUtc: number | null, note?: string | null) =>
      ipcRenderer.invoke(IPC.profilesSetCooldown, id, cooldownUntilUtc, note) as Promise<ProfileRecord>,
    logout: (id: string) => ipcRenderer.invoke(IPC.profilesLogout, id) as Promise<void>,
    delete: (id: string, opts) =>
      ipcRenderer.invoke(IPC.profilesDelete, id, opts) as Promise<{ ok: boolean; blockedReasons?: string[] }>,
    clearCacheOnly: (id: string) => ipcRenderer.invoke(IPC.profilesClearCacheOnly, id) as Promise<void>,
    showContextMenu: (id: string) => ipcRenderer.invoke(IPC.profilesShowContextMenu, id) as Promise<void>
  },
  studio: {
    createProject: (input) => ipcRenderer.invoke(IPC.studioCreateProject, input) as Promise<StudioProject>,
    updateProject: (id, patch) => ipcRenderer.invoke(IPC.studioUpdateProject, id, patch) as Promise<StudioProject>,
    deleteProject: (id) => ipcRenderer.invoke(IPC.studioDeleteProject, id) as Promise<void>,
    createShot: (input) => ipcRenderer.invoke(IPC.studioCreateShot, input) as Promise<StudioShot>,
    updateShot: (id, patch) => ipcRenderer.invoke(IPC.studioUpdateShot, id, patch) as Promise<StudioShot>,
    duplicateShot: (id) => ipcRenderer.invoke(IPC.studioDuplicateShot, id) as Promise<StudioShot>,
    reorderShot: (shotId, direction) =>
      ipcRenderer.invoke(IPC.studioReorderShot, shotId, direction) as Promise<void>,
    deleteShot: (id) => ipcRenderer.invoke(IPC.studioDeleteShot, id) as Promise<void>,
    launchShotInMuse: (input) =>
      ipcRenderer.invoke(IPC.studioLaunchShot, input) as Promise<{ ok: boolean; profileId?: string; reason?: string }>
  },
  media: {
    importReferences: (profileId?: string | null) =>
      ipcRenderer.invoke(IPC.mediaImportReferences, profileId) as Promise<{
        imported: MediaItem[]
        skipped: Array<{ name: string; reason: string }>
      }>,
    linkToShot: (mediaId, shotId, asRole) =>
      ipcRenderer.invoke(IPC.mediaLinkToShot, mediaId, shotId, asRole) as Promise<void>,
    delete: (mediaId: string) => ipcRenderer.invoke(IPC.mediaDelete, mediaId) as Promise<void>,
    copyPath: (mediaId: string) => ipcRenderer.invoke(IPC.mediaCopyPath, mediaId) as Promise<string>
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
    setRendering: (profileId: string, enabled: boolean, shotId?: string | null) =>
      ipcRenderer.invoke(IPC.viewSetRendering, profileId, enabled, shotId) as Promise<void>,
    setActiveShot: (profileId: string, shotId: string | null) =>
      ipcRenderer.invoke(IPC.viewSetActiveShot, profileId, shotId) as Promise<void>,
    hibernateAllIdle: () => ipcRenderer.invoke(IPC.viewHibernateAllIdle) as Promise<number>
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
