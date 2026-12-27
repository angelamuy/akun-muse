import { create } from 'zustand'
import { createDefaultWorkspace } from '../../../shared/schemas'
import type {
  AppSettings,
  Folder,
  Profile,
  ProfileRuntimeStatus,
  RuntimeMap,
  WorkspaceData
} from '../../../shared/types'

export type ModalState =
  | { type: 'profile'; mode: 'create'; folderId: string | null }
  | { type: 'profile'; mode: 'edit'; profileId: string }
  | { type: 'folder'; mode: 'create' }
  | { type: 'folder'; mode: 'edit'; folderId: string }
  | { type: 'settings' }
  | { type: 'confirm-delete-profile'; profileId: string }
  | { type: 'confirm-delete-folder'; folderId: string }
  | null

export interface ContextMenuState {
  x: number
  y: number
  profileId: string
}

export interface ToastState {
  id: number
  message: string
  tone: 'info' | 'success' | 'error'
}

interface AppState {
  ready: boolean
  data: WorkspaceData
  runtime: RuntimeMap
  activeProfileId: string | null
  search: string
  modal: ModalState
  contextMenu: ContextMenuState | null
  toast: ToastState | null
  /** Snapshot latar belakang saat overlay aktif (data URL gambar blur). */
  overlaySnapshot: string | null
  /** Menandai sedang ada modal/overlay yang membutuhkan view disembunyikan. */
  overlayActive: boolean
  /** Tema efektif yang sedang dipakai (hasil resolusi 'system'). */
  isDark: boolean

  init: () => Promise<void>
  setData: (data: WorkspaceData) => void
  setRuntime: (profileId: string, status: ProfileRuntimeStatus) => void
  setSearch: (q: string) => void
  setModal: (modal: ModalState) => void
  openContextMenu: (menu: ContextMenuState) => void
  closeContextMenu: () => void
  showToast: (message: string, tone?: ToastState['tone']) => void
  clearToast: () => void
  setOverlaySnapshot: (url: string | null) => void
  setOverlayActive: (active: boolean) => void
  setActiveProfileId: (id: string | null) => void
  setIsDark: (isDark: boolean) => void

  // Aksi yang memanggil IPC
  activateProfile: (profileId: string) => Promise<void>
  createProfile: (input: { name: string; avatarText: string; avatarColor: string; folderId: string | null }) => Promise<Profile>
  updateProfile: (id: string, patch: Partial<Pick<Profile, 'name' | 'avatarText' | 'avatarColor' | 'folderId' | 'isPinned' | 'sortOrder'>>) => Promise<void>
  deleteProfile: (id: string) => Promise<void>
  clearCacheOnly: (id: string) => Promise<void>
  hibernateProfile: (id: string) => Promise<void>
  hibernateAllInactive: () => Promise<void>
  createFolder: (name: string) => Promise<Folder>
  updateFolder: (id: string, patch: Partial<Pick<Folder, 'name' | 'isCollapsed' | 'sortOrder'>>) => Promise<void>
  deleteFolder: (id: string) => Promise<void>
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>
  toggleTheme: () => Promise<void>
  toggleSidebarCompact: () => Promise<void>
}

let toastSeq = 0
let toastTimer: ReturnType<typeof setTimeout> | null = null

const api = (): typeof window.akunMuse => window.akunMuse

export const useAppStore = create<AppState>((set, get) => ({
  ready: false,
  data: createDefaultWorkspace(),
  runtime: {},
  activeProfileId: null,
  search: '',
  modal: null,
  contextMenu: null,
  toast: null,
  overlaySnapshot: null,
  overlayActive: false,
  isDark: false,

  init: async () => {
    const snap = await api().workspace.getAll()
    set({
      ready: true,
      data: snap.data,
      runtime: snap.runtime,
      activeProfileId: snap.data.lastActiveProfileId
    })
    api().events.onWorkspaceChanged((data) => {
      set({ data })
    })
    api().events.onRuntimeUpdate(({ profileId, status }) => {
      set((s) => ({ runtime: { ...s.runtime, [profileId]: status } }))
    })
  },

  setData: (data) => set({ data }),
  setRuntime: (profileId, status) => set((s) => ({ runtime: { ...s.runtime, [profileId]: status } })),
  setSearch: (search) => set({ search }),
  setModal: (modal) => set({ modal, contextMenu: null }),
  openContextMenu: (contextMenu) => set({ contextMenu }),
  closeContextMenu: () => set({ contextMenu: null }),
  showToast: (message, tone = 'info') => {
    if (toastTimer) clearTimeout(toastTimer)
    const id = ++toastSeq
    set({ toast: { id, message, tone } })
    toastTimer = setTimeout(() => {
      if (get().toast?.id === id) set({ toast: null })
    }, 3200)
  },
  clearToast: () => set({ toast: null }),
  setOverlaySnapshot: (overlaySnapshot) => set({ overlaySnapshot }),
  setOverlayActive: (overlayActive) => set({ overlayActive }),
  setActiveProfileId: (activeProfileId) => set({ activeProfileId }),
  setIsDark: (isDark) => set({ isDark }),

  activateProfile: async (profileId) => {
    const prev = get().activeProfileId
    set({ activeProfileId: profileId, contextMenu: null })
    try {
      await api().view.activate(profileId)
    } catch (err) {
      set({ activeProfileId: prev })
      get().showToast(errorMessage(err), 'error')
    }
  },

  createProfile: async (input) => {
    const profile = await api().profiles.create(input)
    set({ activeProfileId: profile.id })
    return profile
  },

  updateProfile: async (id, patch) => {
    await api().profiles.update(id, patch)
  },

  deleteProfile: async (id) => {
    const wasActive = get().activeProfileId === id
    await api().profiles.delete(id)
    if (wasActive) {
      const next = get().data.profiles.find((p) => p.id !== id)
      set({ activeProfileId: next?.id ?? null })
    }
  },

  clearCacheOnly: async (id) => {
    await api().profiles.clearCacheOnly(id)
  },

  hibernateProfile: async (id) => {
    await api().view.hibernate(id)
  },

  hibernateAllInactive: async () => {
    const { count } = await api().view.hibernateAllInactive()
    get().showToast(
      count > 0 ? `${count} akun ditidurkan — RAM dibebaskan` : 'Tidak ada akun lain yang sedang hidup',
      'success'
    )
  },

  createFolder: async (name) => {
    const folder = await api().folders.create(name)
    return folder
  },

  updateFolder: async (id, patch) => {
    await api().folders.update(id, patch)
  },

  deleteFolder: async (id) => {
    await api().folders.delete(id)
  },

  updateSettings: async (patch) => {
    await api().workspace.updateSettings(patch)
  },

  toggleTheme: async () => {
    const next: AppSettings['theme'] = get().isDark ? 'light' : 'dark'
    await api().workspace.updateSettings({ theme: next })
  },

  toggleSidebarCompact: async () => {
    const compact = get().data.settings.sidebarCompact
    await api().workspace.updateSettings({ sidebarCompact: !compact })
  }
}))

export function errorMessage(err: unknown): string {
  if (err instanceof Error) {
    // Electron membungkus pesan IPC: "Error invoking remote method 'x': Error: pesan"
    const m = err.message.match(/Error: (.*)$/)
    return m ? m[1] : err.message
  }
  return String(err)
}
