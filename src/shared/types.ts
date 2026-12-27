export type ThemeMode = 'light' | 'dark' | 'system'

export interface AppSettings {
  theme: ThemeMode
  sidebarCompact: boolean
  /** Default: 30 menit */
  defaultHibernateMinutes: number
  /** Default: 5 akun aktif serentak */
  maxActiveViews: number
  /** Default: 'https://muse.ai' */
  baseUrl: string
}

export interface Folder {
  id: string
  name: string
  isCollapsed: boolean
  sortOrder: number
  createdAt: number
}

export interface Profile {
  id: string
  folderId: string | null
  name: string
  /** 1–2 karakter inisial */
  avatarText: string
  /** Hex color */
  avatarColor: string
  lastUrl: string
  zoomFactor: number
  isPinned: boolean
  sortOrder: number
  /** Unix epoch ms */
  lastOpenedAt: number | null
  createdAt: number
  updatedAt: number
}

export interface WorkspaceData {
  schemaVersion: 1
  lastActiveProfileId: string | null
  settings: AppSettings
  folders: Folder[]
  profiles: Profile[]
}

export type ProfileRuntimeState = 'sleeping' | 'loading' | 'active' | 'crashed'

export interface ProfileRuntimeStatus {
  state: ProfileRuntimeState
  currentUrl: string
  canGoBack: boolean
  canGoForward: boolean
  lastOpenedAt: number | null
}

export type RuntimeMap = Record<string, ProfileRuntimeStatus>

export interface ViewBounds {
  x: number
  y: number
  width: number
  height: number
}

export interface CreateProfileInput {
  name: string
  avatarText: string
  avatarColor: string
  folderId: string | null
}

export type ProfileUpdatePatch = Partial<
  Pick<Profile, 'name' | 'avatarText' | 'avatarColor' | 'folderId' | 'isPinned' | 'sortOrder'>
>

export type FolderUpdatePatch = Partial<Pick<Folder, 'name' | 'isCollapsed' | 'sortOrder'>>

export type NavigateAction = 'back' | 'forward' | 'reload' | 'hard-reload' | 'home'

export interface WorkspaceSnapshot {
  data: WorkspaceData
  runtime: RuntimeMap
}

export interface OverlayResult {
  snapshotDataUrl?: string
}

/** Kontrak API yang diekspos ke Renderer lewat contextBridge (`window.akunMuse`). */
export interface AkunMuseAPI {
  workspace: {
    getAll: () => Promise<WorkspaceSnapshot>
    updateSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>
  }
  profiles: {
    create: (input: CreateProfileInput) => Promise<Profile>
    update: (id: string, patch: ProfileUpdatePatch) => Promise<Profile>
    delete: (id: string) => Promise<void>
    clearCacheOnly: (id: string) => Promise<void>
  }
  folders: {
    create: (name: string) => Promise<Folder>
    update: (id: string, patch: FolderUpdatePatch) => Promise<Folder>
    delete: (id: string) => Promise<void>
  }
  view: {
    activate: (profileId: string) => Promise<void>
    syncBounds: (bounds: ViewBounds | null) => Promise<void>
    setOverlayMode: (active: boolean) => Promise<OverlayResult>
    navigate: (action: NavigateAction) => Promise<void>
    setZoom: (zoomFactor: number) => Promise<void>
    hibernate: (profileId: string) => Promise<void>
    hibernateAllInactive: () => Promise<{ count: number }>
  }
  events: {
    onRuntimeUpdate: (cb: (payload: { profileId: string; status: ProfileRuntimeStatus }) => void) => () => void
    onWorkspaceChanged: (cb: (data: WorkspaceData) => void) => () => void
  }
}

export const IPC = {
  workspaceGetAll: 'workspace:get-all',
  workspaceUpdateSettings: 'workspace:update-settings',
  profilesCreate: 'profiles:create',
  profilesUpdate: 'profiles:update',
  profilesDelete: 'profiles:delete',
  profilesClearCacheOnly: 'profiles:clear-cache-only',
  foldersCreate: 'folders:create',
  foldersUpdate: 'folders:update',
  foldersDelete: 'folders:delete',
  viewActivate: 'view:activate',
  viewSyncBounds: 'view:sync-bounds',
  viewSetOverlayMode: 'view:set-overlay-mode',
  viewNavigate: 'view:navigate',
  viewSetZoom: 'view:set-zoom',
  viewHibernate: 'view:hibernate',
  viewHibernateAllInactive: 'view:hibernate-all-inactive',
  eventRuntimeUpdate: 'event:runtime-update',
  eventWorkspaceChanged: 'event:workspace-changed'
} as const
