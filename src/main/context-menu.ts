import { Menu, type BrowserWindow, type MenuItemConstructorOptions } from 'electron'
import type { ProfileRecord, UiCommand } from '../shared/types'
import type { SessionManager } from './session-manager'
import type { ViewManager } from './view-manager'

export interface ContextMenuDeps {
  sessions: SessionManager
  views: ViewManager
  getWindow: () => BrowserWindow | null
  emitUiCommand: (cmd: UiCommand) => void
  onOpenProfile: (profileId: string) => void
  onLogoutProfile: (profileId: string) => Promise<void>
}

export function showProfileContextMenu(deps: ContextMenuDeps, profile: ProfileRecord): void {
  const { sessions, views, getWindow, emitUiCommand, onOpenProfile, onLogoutProfile } = deps
  const win = getWindow()
  if (!win || win.isDestroyed()) return

  const id = profile.id
  const isLive = views.hasView(id)

  const template: MenuItemConstructorOptions[] = [
    {
      label: 'Buka Muse',
      click: () => onOpenProfile(id)
    },
    {
      label: 'Detail & Reset Video',
      click: () => emitUiCommand({ type: 'navigate', screen: 'profile-detail', profileId: id })
    },
    {
      label: 'Catat Pengamatan Kuota…',
      click: () => emitUiCommand({ type: 'open-record-observation', profileId: id, quotaType: 'general' })
    },
    { type: 'separator' },
    {
      label: 'Tidurkan jika aman',
      enabled: isLive,
      click: () => {
        const res = views.hibernateIfSafe(id)
        if (!res.released && res.reasons.length > 0) {
          emitUiCommand({
            type: 'toast',
            message: `Halaman dilindungi: ${res.reasons.join(', ')}`,
            tone: 'info'
          })
        }
      }
    },
    {
      label: 'Bersihkan Cache Saja',
      click: () => {
        void sessions
          .clearCacheOnly(id)
          .then(() =>
            emitUiCommand({
              type: 'toast',
              message: `Cache “${profile.alias}” dibersihkan (tetap login)`,
              tone: 'success'
            })
          )
          .catch(() =>
            emitUiCommand({
              type: 'toast',
              message: `Gagal membersihkan cache “${profile.alias}”`,
              tone: 'error'
            })
          )
      }
    },
    { type: 'separator' },
    {
      label: 'Edit Profil',
      click: () => emitUiCommand({ type: 'open-profile-modal', mode: 'edit', profileId: id })
    },
    {
      label: 'Keluar dari akun (Logout)',
      click: () => {
        void onLogoutProfile(id).catch(() => undefined)
      }
    },
    { type: 'separator' },
    {
      label: 'Hapus Profil',
      click: () => emitUiCommand({ type: 'open-delete-profile', profileId: id })
    }
  ]

  Menu.buildFromTemplate(template).popup({ window: win })
}
