import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import {
  IPC,
  type AkunMuseAPI,
  type AppSettings,
  type CreateProfileInput,
  type Folder,
  type FolderUpdatePatch,
  type NavigateAction,
  type OverlayResult,
  type Profile,
  type ProfileRuntimeStatus,
  type ProfileUpdatePatch,
  type UiCommand,
  type WorkspaceData,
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
    getAll: () => ipcRenderer.invoke(IPC.workspaceGetAll) as Promise<WorkspaceSnapshot>,
    updateSettings: (patch: Partial<AppSettings>) =>
      ipcRenderer.invoke(IPC.workspaceUpdateSettings, patch) as Promise<AppSettings>
  },
  profiles: {
    create: (input: CreateProfileInput) => ipcRenderer.invoke(IPC.profilesCreate, input) as Promise<Profile>,
    update: (id: string, patch: ProfileUpdatePatch) =>
      ipcRenderer.invoke(IPC.profilesUpdate, id, patch) as Promise<Profile>,
    delete: (id: string) => ipcRenderer.invoke(IPC.profilesDelete, id) as Promise<void>,
    clearCacheOnly: (id: string) => ipcRenderer.invoke(IPC.profilesClearCacheOnly, id) as Promise<void>,
    showContextMenu: (id: string) => ipcRenderer.invoke(IPC.profilesShowContextMenu, id) as Promise<void>
  },
  folders: {
    create: (name: string) => ipcRenderer.invoke(IPC.foldersCreate, name) as Promise<Folder>,
    update: (id: string, patch: FolderUpdatePatch) =>
      ipcRenderer.invoke(IPC.foldersUpdate, id, patch) as Promise<Folder>,
    delete: (id: string) => ipcRenderer.invoke(IPC.foldersDelete, id) as Promise<void>,
    showContextMenu: (id: string) => ipcRenderer.invoke(IPC.foldersShowContextMenu, id) as Promise<void>
  },
  view: {
    activate: (profileId: string) => ipcRenderer.invoke(IPC.viewActivate, profileId) as Promise<void>,
    syncBounds: (bounds) => ipcRenderer.invoke(IPC.viewSyncBounds, bounds) as Promise<void>,
    setOverlayMode: (active: boolean) =>
      ipcRenderer.invoke(IPC.viewSetOverlayMode, active) as Promise<OverlayResult>,
    navigate: (action: NavigateAction) => ipcRenderer.invoke(IPC.viewNavigate, action) as Promise<void>,
    setZoom: (zoomFactor: number) => ipcRenderer.invoke(IPC.viewSetZoom, zoomFactor) as Promise<void>,
    hibernate: (profileId: string) => ipcRenderer.invoke(IPC.viewHibernate, profileId) as Promise<void>,
    hibernateAllInactive: () => ipcRenderer.invoke(IPC.viewHibernateAllInactive) as Promise<{ count: number }>
  },
  events: {
    onRuntimeUpdate: (cb: (payload: { profileId: string; status: ProfileRuntimeStatus }) => void) =>
      subscribe(IPC.eventRuntimeUpdate, cb),
    onWorkspaceChanged: (cb: (data: WorkspaceData) => void) => subscribe(IPC.eventWorkspaceChanged, cb),
    onUiCommand: (cb: (cmd: UiCommand) => void) => subscribe(IPC.eventUiCommand, cb)
  }
}

contextBridge.exposeInMainWorld('akunMuse', api)
