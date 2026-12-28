import { create } from 'zustand'
import { createDefaultWorkspace } from '../../../shared/schemas'
import type {
  AppSettings,
  Folder,
  Profile,
  RuntimeMap,
  UiCommand,
  WorkspaceData
} from '../../../shared/types'
import { getOrderedProfiles } from '../utils/profileOrder'

export type ModalState =
  | { type: 'profile'; mode: 'create'; folderId: string | null }
  | { type: 'profile'; mode: 'edit'; profileId: string }
  | { type: 'folder'; mode: 'create' }
  | { type: 'folder'; mode: 'edit'; folderId: string }
  | { type: 'settings' }
  | { type: 'confirm-delete-profile'; profileId: string }
  | { type: 'confirm-delete-folder'; folderId: string }
  | null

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
  toast: ToastState | null
  /** Snapshot latar belakang saat overlay aktif (data URL gambar blur). */
  overlaySnapshot: string | null
  /** Tema efektif yang sedang dipakai (hasil resolusi 'system'). */
  isDark: boolean

  init: () => Promise<void>
  setSearch: (q: string) => void
  setModal: (modal: ModalState) => void
  showToast: (message: string, tone?: ToastState['tone']) => void
  setOverlaySnapshot: (url: string | null) => void
  setIsDark: (isDark: boolean) => void

  // Aksi yang memanggil IPC
  activateProfile: (profileId: string) => Promise<void>
  createProfile: (input: { name: string; avatarText: string; avatarColor: string; folderId: string | null }) => Promise<Profile>
  updateProfile: (id: string, patch: Partial<Pick<Profile, 'name' | 'avatarText' | 'avatarColor' | 'folderId' | 'isPinned' | 'sortOrder'>>) => Promise<void>
  deleteProfile: (id: string) => Promise<void>
  showProfileContextMenu: (id: string) => Promise<void>
  hibernateAllInactive: () => Promise<void>
  createFolder: (name: string) => Promise<Folder>
  updateFolder: (id: string, patch: Partial<Pick<Folder, 'name' | 'isCollapsed' | 'sortOrder'>>) => Promise<void>
  deleteFolder: (id: string) => Promise<void>
  showFolderContextMenu: (id: string) => Promise<void>
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>
  toggleTheme: () => Promise<void>
  toggleSidebarCompact: () => Promise<void>
}

let toastSeq = 0
let toastTimer: ReturnType<typeof setTimeout> | null = null
let listenersBound = false

const api = (): typeof window.akunMuse => window.akunMuse

function handleUiCommand(cmd: UiCommand, get: () => AppState): void {
  const s = get()
  switch (cmd.type) {
    case 'open-profile-modal':
      s.setModal(
        cmd.mode === 'create'
          ? { type: 'profile', mode: 'create', folderId: cmd.folderId }
          : { type: 'profile', mode: 'edit', profileId: cmd.profileId }
      )
      break
    case 'open-folder-modal':
      s.setModal(
        cmd.mode === 'create'
          ? { type: 'folder', mode: 'create' }
          : { type: 'folder', mode: 'edit', folderId: cmd.folderId }
      )
      break
    case 'open-delete-profile':
      s.setModal({ type: 'confirm-delete-profile', profileId: cmd.profileId })
      break
    case 'open-delete-folder':
      s.setModal({ type: 'confirm-delete-folder', folderId: cmd.folderId })
      break
    case 'toast':
      s.showToast(cmd.message, cmd.tone)
      break
    case 'shortcut-switch-index': {
      if (s.modal !== null) return
      const id = getOrderedProfiles(s.data)[cmd.index]
      if (id) void s.activateProfile(id)
      break
    }
    case 'shortcut-toggle-sidebar':
      if (s.modal !== null) return
      void s.toggleSidebarCompact()
      break
    case 'shortcut-hibernate-all-inactive':
      if (s.modal !== null) return
      void s.hibernateAllInactive()
      break
  }
}

export const useAppStore = create<AppState>((set, get) => ({
  ready: false,
  data: createDefaultWorkspace(),
  runtime: {},
  activeProfileId: null,
  search: '',
  modal: null,
  toast: null,
  overlaySnapshot: null,
  isDark: false,

  init: async () => {
    if (!listenersBound) {
      listenersBound = true
      api().events.onWorkspaceChanged((data) => {
        set((s) => {
          const validIds = new Set(data.profiles.map((p) => p.id))
          const nextRuntime: RuntimeMap = {}
          for (const [id, status] of Object.entries(s.runtime)) {
            if (validIds.has(id)) nextRuntime[id] = status
          }
          const activeStillExists = s.activeProfileId !== null && validIds.has(s.activeProfileId)
          return {
            data,
            runtime: nextRuntime,
            activeProfileId: activeStillExists ? s.activeProfileId : data.lastActiveProfileId
          }
        })
      })
      api().events.onRuntimeUpdate(({ profileId, status }) => {
        set((s) => {
          if (s.ready && !s.data.profiles.some((p) => p.id === profileId)) return s
          return { runtime: { ...s.runtime, [profileId]: status } }
        })
      })
      api().events.onUiCommand((cmd) => {
        handleUiCommand(cmd, get)
      })
    }

    const snap = await api().workspace.getAll()
    set((s) => {
      const validIds = new Set(snap.data.profiles.map((p) => p.id))
      const mergedRuntime: RuntimeMap = { ...snap.runtime }
      for (const [id, status] of Object.entries(s.runtime)) {
        if (validIds.has(id) && !(id in mergedRuntime)) mergedRuntime[id] = status
      }
      return {
        ready: true,
        data: snap.data,
        runtime: mergedRuntime,
        activeProfileId: snap.data.lastActiveProfileId
      }
    })
  },

  setSearch: (search) => set({ search }),
  setModal: (modal) => set({ modal }),
  showToast: (message, tone = 'info') => {
    if (toastTimer) clearTimeout(toastTimer)
    const id = ++toastSeq
    set({ toast: { id, message, tone } })
    toastTimer = setTimeout(() => {
      if (get().toast?.id === id) set({ toast: null })
    }, 3200)
  },
  setOverlaySnapshot: (overlaySnapshot) => set({ overlaySnapshot }),
  setIsDark: (isDark) => set({ isDark }),

  activateProfile: async (profileId) => {
    const prev = get().activeProfileId
    set({ activeProfileId: profileId })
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
    await api().profiles.delete(id)
  },

  showProfileContextMenu: async (id) => {
    await api().profiles.showContextMenu(id)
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

  showFolderContextMenu: async (id) => {
    await api().folders.showContextMenu(id)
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
