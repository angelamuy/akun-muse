import { Menu, type BrowserWindow, type MenuItemConstructorOptions } from 'electron'
import type { Profile, UiCommand, WorkspaceData } from '../shared/types'
import type { SessionManager } from './session-manager'
import type { StoreManager } from './store-manager'
import type { ViewManager } from './view-manager'

export interface ContextMenuDeps {
  store: StoreManager
  sessions: SessionManager
  views: ViewManager
  getWindow: () => BrowserWindow | null
  emitWorkspace: (data: WorkspaceData) => void
  emitUiCommand: (cmd: UiCommand) => void
  activateProfile: (profile: Profile) => Promise<{ created: boolean }>
}

export function showProfileContextMenu(deps: ContextMenuDeps, profile: Profile): void {
  const { store, sessions, views, getWindow, emitWorkspace, emitUiCommand, activateProfile } = deps
  const win = getWindow()
  if (!win || win.isDestroyed()) return

  const id = profile.id
  const folders = [...store.getData().folders].sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt - b.createdAt)

  const reloadProfile = async (action: 'reload' | 'hard-reload'): Promise<void> => {
    const p = store.getData().profiles.find((x) => x.id === id)
    if (!p) return
    if (views.getActiveId() !== id) {
      const { created } = await activateProfile(p)
      if (created) return
    }
    views.navigate(action)
  }

  const moveToFolder = (folderId: string | null): void => {
    void store
      .update((d) => {
        const p = d.profiles.find((x) => x.id === id)
        if (!p) return
        p.folderId = folderId
        p.updatedAt = Date.now()
      })
      .then((next) => emitWorkspace(next))
      .catch(() => undefined)
  }

  const folderItems: MenuItemConstructorOptions[] = [
    {
      label: 'Tanpa folder',
      type: 'radio',
      checked: profile.folderId === null,
      click: () => moveToFolder(null)
    },
    ...folders.map(
      (f): MenuItemConstructorOptions => ({
        label: f.name,
        type: 'radio',
        checked: profile.folderId === f.id,
        click: () => moveToFolder(f.id)
      })
    )
  ]

  const template: MenuItemConstructorOptions[] = [
    {
      label: 'Muat Ulang',
      accelerator: 'CmdOrCtrl+R',
      click: () => {
        void reloadProfile('reload').catch(() => undefined)
      }
    },
    {
      label: 'Muat Ulang Keras',
      accelerator: 'CmdOrCtrl+Shift+R',
      click: () => {
        void reloadProfile('hard-reload').catch(() => undefined)
      }
    },
    {
      label: 'Tidurkan Akun',
      enabled: views.hasView(id),
      click: () => {
        views.hibernate(id)
      }
    },
    {
      label: 'Bersihkan Cache Saja',
      click: () => {
        void sessions
          .clearCacheOnly(id)
          .then(() => {
            emitUiCommand({
              type: 'toast',
              message: `Cache “${profile.name}” dibersihkan (tetap login)`,
              tone: 'success'
            })
          })
          .catch(() => {
            emitUiCommand({
              type: 'toast',
              message: `Gagal membersihkan cache “${profile.name}”`,
              tone: 'error'
            })
          })
      }
    },
    { type: 'separator' },
    {
      label: profile.isPinned ? 'Lepas Sematan' : 'Pin ke Atas',
      click: () => {
        void store
          .update((d) => {
            const p = d.profiles.find((x) => x.id === id)
            if (!p) return
            p.isPinned = !p.isPinned
            p.updatedAt = Date.now()
          })
          .then((next) => emitWorkspace(next))
          .catch(() => undefined)
      }
    },
    {
      label: 'Edit Profil',
      click: () => {
        emitUiCommand({ type: 'open-profile-modal', mode: 'edit', profileId: id })
      }
    },
    {
      label: 'Pindah Folder',
      submenu: folderItems
    },
    { type: 'separator' },
    {
      label: 'Hapus Profil',
      click: () => {
        emitUiCommand({ type: 'open-delete-profile', profileId: id })
      }
    }
  ]

  Menu.buildFromTemplate(template).popup({ window: win })
}

export function showFolderContextMenu(deps: ContextMenuDeps, folderId: string): void {
  const win = deps.getWindow()
  if (!win || win.isDestroyed()) return

  Menu.buildFromTemplate([
    {
      label: 'Tambah Akun di Folder',
      click: () => deps.emitUiCommand({ type: 'open-profile-modal', mode: 'create', folderId })
    },
    {
      label: 'Ganti Nama Folder',
      click: () => deps.emitUiCommand({ type: 'open-folder-modal', mode: 'edit', folderId })
    },
    { type: 'separator' },
    {
      label: 'Hapus Folder',
      click: () => deps.emitUiCommand({ type: 'open-delete-folder', folderId })
    }
  ]).popup({ window: win })
}
