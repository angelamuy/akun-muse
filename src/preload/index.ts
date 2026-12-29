import { contextBridge, ipcRenderer, webUtils, type IpcRendererEvent } from 'electron'
import {
  IPC,
  type AkunMuseAPI,
  type AppSettings,
  type AuthState,
  type BackupRecord,
  type CreateProfileInput,
  type InjectToMuseResult,
  type MediaItem,
  type NavigateAction,
  type OpenProfileResult,
  type ProductionPackage,
  type ProfileRecord,
  type ProfileRuntimeStatus,
  type ProfileUpdatePatch,
  type ResourceMetrics,
  type UiCommand,
  type WorkflowProject,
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
  workflow: {
    createProject: (input) => ipcRenderer.invoke(IPC.workflowCreateProject, input) as Promise<WorkflowProject>,
    updateProject: (id, patch) =>
      ipcRenderer.invoke(IPC.workflowUpdateProject, id, patch) as Promise<WorkflowProject>,
    duplicateProject: (id) => ipcRenderer.invoke(IPC.workflowDuplicateProject, id) as Promise<WorkflowProject>,
    deleteProject: (id) => ipcRenderer.invoke(IPC.workflowDeleteProject, id) as Promise<void>,
    buildZipPackage: (projectId) =>
      ipcRenderer.invoke(IPC.workflowBuildZip, projectId) as Promise<{
        ok: boolean
        pkg?: ProductionPackage
        reason?: string
      }>,
    startDragZip: (packageId) => {
      ipcRenderer.send(IPC.workflowStartDragZip, packageId)
    },
    injectToMuse: (input) =>
      ipcRenderer.invoke(IPC.workflowInjectToMuse, input) as Promise<InjectToMuseResult>,
    exportZipCopy: (packageId) =>
      ipcRenderer.invoke(IPC.workflowExportZipCopy, packageId) as Promise<{ ok: boolean; filePath?: string }>,
    revealPackageZip: (packageId) => ipcRenderer.invoke(IPC.workflowRevealZip, packageId) as Promise<void>,
    openPackageFolder: (packageId) => ipcRenderer.invoke(IPC.workflowOpenFolder, packageId) as Promise<void>,
    copyPackageZipPath: (packageId) => ipcRenderer.invoke(IPC.workflowCopyZipPath, packageId) as Promise<string>,
    deletePackage: (packageId) => ipcRenderer.invoke(IPC.workflowDeletePackage, packageId) as Promise<void>,
    launchPackageInMuse: (input) =>
      ipcRenderer.invoke(IPC.workflowLaunchInMuse, input) as Promise<{
        ok: boolean
        profileId?: string
        packageId?: string
        inject?: InjectToMuseResult
        reason?: string
      }>
  },
  media: {
    importReferences: (profileId?: string | null) =>
      ipcRenderer.invoke(IPC.mediaImportReferences, profileId) as Promise<{
        imported: MediaItem[]
        skipped: Array<{ name: string; reason: string }>
      }>,
    importDroppedFiles: (files: File[], profileId?: string | null) => {
      const paths = files
        .map((file) => {
          try {
            return webUtils.getPathForFile(file)
          } catch {
            return ''
          }
        })
        .filter((p) => p.length > 0)
      return ipcRenderer.invoke(IPC.mediaImportPaths, paths, profileId) as Promise<{
        imported: MediaItem[]
        skipped: Array<{ name: string; reason: string }>
      }>
    },
    attachToProject: (mediaId, projectId) =>
      ipcRenderer.invoke(IPC.mediaAttachToProject, mediaId, projectId) as Promise<void>,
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
    openProfile: (profileId: string, opts) =>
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
    setRendering: (profileId: string, enabled: boolean, projectId?: string | null) =>
      ipcRenderer.invoke(IPC.viewSetRendering, profileId, enabled, projectId) as Promise<void>,
    setActiveProject: (profileId: string, projectId: string | null) =>
      ipcRenderer.invoke(IPC.viewSetActiveProject, profileId, projectId) as Promise<void>,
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
