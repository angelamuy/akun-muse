import { Menu, type BrowserWindow, type MenuItemConstructorOptions } from 'electron'
import type { ProfileRecord, ProfileRuntimeStatus } from '../shared/types'

export interface ProfileMenuActions {
  onOpenMuse: () => void
  onToggleRendering: () => void
  onSetCooldown: (minutes: number | null) => void
  onHibernate: () => void
  onClearCache: () => void
  onEdit: () => void
  onLogout: () => void
  onDelete: () => void
}

export function showProfileContextMenu(
  win: BrowserWindow | null,
  profile: ProfileRecord,
  runtime: ProfileRuntimeStatus,
  actions: ProfileMenuActions
): void {
  if (!win || win.isDestroyed()) return
  const isLive = runtime.pageState !== 'sleeping'
  const inCooldown = Boolean(profile.cooldownUntilUtc && profile.cooldownUntilUtc > Date.now())

  const template: MenuItemConstructorOptions[] = [
    { label: `Buka “${profile.alias}” di Layar Muse`, click: actions.onOpenMuse },
    {
      label: runtime.isRendering ? 'Hentikan Tanda Sedang Render' : 'Tandai Sedang Render (Tahan Hidup)',
      enabled: isLive,
      click: actions.onToggleRendering
    },
    {
      label: 'Cooldown / Limit',
      submenu: [
        { label: 'Reset ke Siap', enabled: inCooldown, click: () => actions.onSetCooldown(null) },
        { type: 'separator' },
        { label: 'Cooldown 1 jam', click: () => actions.onSetCooldown(60) },
        { label: 'Cooldown 3 jam', click: () => actions.onSetCooldown(180) },
        { label: 'Cooldown 6 jam', click: () => actions.onSetCooldown(360) },
        { label: 'Cooldown 12 jam', click: () => actions.onSetCooldown(720) },
        { label: 'Cooldown 24 jam', click: () => actions.onSetCooldown(1440) }
      ]
    },
    { type: 'separator' },
    { label: 'Tidurkan Halaman', enabled: isLive, click: actions.onHibernate },
    { label: 'Bersihkan Cache Saja', click: actions.onClearCache },
    { type: 'separator' },
    { label: 'Edit Akun…', click: actions.onEdit },
    { label: 'Logout Sesi', click: actions.onLogout },
    { label: 'Hapus Akun…', click: actions.onDelete }
  ]

  Menu.buildFromTemplate(template).popup({ window: win })
}
