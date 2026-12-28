import { randomUUID } from 'node:crypto'
import { BrowserWindow, ipcMain, type IpcMainInvokeEvent } from 'electron'
import { deriveAvatarColor, deriveAvatarText } from '../shared/constants'
import {
  boundsSchema,
  createFolderSchema,
  createProfileSchema,
  idSchema,
  navigateActionSchema,
  settingsPatchSchema,
  updateFolderPatchSchema,
  updateProfilePatchSchema,
  zoomSchema
} from '../shared/schemas'
import {
  IPC,
  type AppSettings,
  type Folder,
  type OverlayResult,
  type Profile,
  type ProfileRuntimeStatus,
  type UiCommand,
  type WorkspaceData,
  type WorkspaceSnapshot
} from '../shared/types'
import { showFolderContextMenu, showProfileContextMenu } from './context-menu'
import type { HibernateManager } from './hibernate-manager'
import type { SessionManager } from './session-manager'
import type { StoreManager } from './store-manager'
import type { ViewManager } from './view-manager'

export interface IpcContext {
  store: StoreManager
  sessions: SessionManager
  views: ViewManager
  hibernate: HibernateManager
  getWindow: () => BrowserWindow | null
}

function okSender(ctx: IpcContext, event: IpcMainInvokeEvent): boolean {
  const win = ctx.getWindow()
  return !!win && !win.isDestroyed() && event.sender === win.webContents
}

function broadcast(ctx: IpcContext, channel: string, payload: unknown): void {
  const win = ctx.getWindow()
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload)
}

function emitRuntime(ctx: IpcContext, profileId: string, status: ProfileRuntimeStatus): void {
  broadcast(ctx, IPC.eventRuntimeUpdate, { profileId, status })
}

function emitWorkspace(ctx: IpcContext, data: WorkspaceData): void {
  broadcast(ctx, IPC.eventWorkspaceChanged, data)
}

function emitUiCommand(ctx: IpcContext, cmd: UiCommand): void {
  broadcast(ctx, IPC.eventUiCommand, cmd)
}

export function registerIpcHandlers(ctx: IpcContext): void {
  const { store, sessions, views, hibernate } = ctx

  const handle = <T>(channel: string, fn: (event: IpcMainInvokeEvent, ...args: unknown[]) => Promise<T> | T): void => {
    ipcMain.removeHandler(channel)
    ipcMain.handle(channel, async (event, ...args) => {
      if (!okSender(ctx, event)) throw new Error('Pengirim IPC tidak dikenal')
      return fn(event, ...args)
    })
  }

  const findProfile = (id: string): Profile => {
    const p = store.getData().profiles.find((x) => x.id === id)
    if (!p) throw new Error(`Profil tidak ditemukan: ${id}`)
    return p
  }

  const findFolder = (id: string): Folder => {
    const f = store.getData().folders.find((x) => x.id === id)
    if (!f) throw new Error(`Folder tidak ditemukan: ${id}`)
    return f
  }

  const activateAndPersist = async (profile: Profile): Promise<{ created: boolean }> => {
    const { created } = views.activate(profile, { persistLastOpened: false })
    const after = await store.update((d) => {
      d.lastActiveProfileId = profile.id
      const p = d.profiles.find((x) => x.id === profile.id)
      if (p) {
        p.lastOpenedAt = Date.now()
        p.updatedAt = Date.now()
      }
    })
    emitWorkspace(ctx, after)
    if (created) hibernate.enforceCap()
    return { created }
  }

  const menuDeps = {
    store,
    sessions,
    views,
    getWindow: ctx.getWindow,
    emitWorkspace: (data: WorkspaceData) => emitWorkspace(ctx, data),
    emitUiCommand: (cmd: UiCommand) => emitUiCommand(ctx, cmd),
    activateProfile: activateAndPersist
  }

  // -------------------------------------------------------------------------
  // Workspace
  // -------------------------------------------------------------------------

  handle<WorkspaceSnapshot>(IPC.workspaceGetAll, () => ({
    data: store.getData(),
    runtime: views.getAllRuntime()
  }))

  handle<AppSettings>(IPC.workspaceUpdateSettings, async (_e, patch) => {
    const parsed = settingsPatchSchema.parse(patch ?? {})
    const next = await store.update((d) => {
      d.settings = { ...d.settings, ...parsed }
    })
    emitWorkspace(ctx, next)
    if (parsed.maxActiveViews !== undefined) hibernate.enforceCap()
    return next.settings
  })

  // -------------------------------------------------------------------------
  // Profiles
  // -------------------------------------------------------------------------

  handle<Profile>(IPC.profilesCreate, async (_e, input) => {
    const parsed = createProfileSchema.parse(input)
    const data = store.getData()
    const folderId = parsed.folderId && data.folders.some((f) => f.id === parsed.folderId) ? parsed.folderId : null
    const now = Date.now()
    const name = parsed.name.trim()
    const profile: Profile = {
      id: randomUUID(),
      folderId,
      name,
      avatarText: parsed.avatarText.trim() || deriveAvatarText(name),
      avatarColor: parsed.avatarColor || deriveAvatarColor(name),
      lastUrl: data.settings.baseUrl,
      zoomFactor: 1,
      isPinned: false,
      sortOrder: data.profiles.length,
      lastOpenedAt: null,
      createdAt: now,
      updatedAt: now
    }
    const next = await store.update((d) => {
      d.profiles.push(profile)
    })
    emitWorkspace(ctx, next)

    // Profil baru langsung terbuka di panel kanan (sesuai alur kerja pengguna).
    await activateAndPersist(profile)
    return store.getData().profiles.find((p) => p.id === profile.id) ?? profile
  })

  handle<Profile>(IPC.profilesUpdate, async (_e, rawId, rawPatch) => {
    const id = idSchema.parse(rawId)
    const patch = updateProfilePatchSchema.parse(rawPatch ?? {})
    findProfile(id)
    let updated: Profile | null = null
    const next = await store.update((d) => {
      const p = d.profiles.find((x) => x.id === id)
      if (!p) return
      if (patch.name !== undefined) p.name = patch.name
      if (patch.avatarText !== undefined) p.avatarText = patch.avatarText
      if (patch.avatarColor !== undefined) p.avatarColor = patch.avatarColor
      if (patch.isPinned !== undefined) p.isPinned = patch.isPinned
      if (patch.sortOrder !== undefined) p.sortOrder = patch.sortOrder
      if (patch.folderId !== undefined) {
        p.folderId = patch.folderId && d.folders.some((f) => f.id === patch.folderId) ? patch.folderId : null
      }
      p.updatedAt = Date.now()
      updated = { ...p }
    })
    emitWorkspace(ctx, next)
    if (!updated) throw new Error(`Profil tidak ditemukan: ${id}`)
    return updated
  })

  handle<void>(IPC.profilesDelete, async (_e, rawId) => {
    const id = idSchema.parse(rawId)
    findProfile(id)

    const wasActiveView = views.getActiveId() === id
    const wasLastActive = store.getData().lastActiveProfileId === id

    // 1. Hancurkan view.
    views.destroyView(id)
    // 2. Bersihkan storage & cache sesi (tunggu sampai selesai).
    await sessions.clearStorage(id)
    // 3. Hapus data profil dari JSON.
    const next = await store.update((d) => {
      d.profiles = d.profiles.filter((p) => p.id !== id)
      if (d.lastActiveProfileId === id) d.lastActiveProfileId = null
    })

    // 4. Jika profil yang dihapus sedang tampil/terakhir aktif, tampilkan profil lain bila ada.
    if ((wasActiveView || wasLastActive) && next.profiles.length > 0) {
      const fallback = next.profiles.find((p) => p.id === next.lastActiveProfileId) ?? next.profiles[0]
      await activateAndPersist(fallback)
    } else {
      emitWorkspace(ctx, next)
    }

    // 5. Hapus direktori partisi fisik (setelah sesi dilepas dari semua view).
    await sessions.purgePartitionOnDelete(id)
  })

  handle<void>(IPC.profilesClearCacheOnly, async (_e, rawId) => {
    const id = idSchema.parse(rawId)
    findProfile(id)
    await sessions.clearCacheOnly(id)
  })

  handle<void>(IPC.profilesShowContextMenu, (_e, rawId) => {
    const id = idSchema.parse(rawId)
    const profile = findProfile(id)
    showProfileContextMenu(menuDeps, profile)
  })

  // -------------------------------------------------------------------------
  // Folders
  // -------------------------------------------------------------------------

  handle<Folder>(IPC.foldersCreate, async (_e, rawName) => {
    const name = createFolderSchema.parse(rawName)
    const folder: Folder = {
      id: randomUUID(),
      name,
      isCollapsed: false,
      sortOrder: store.getData().folders.length,
      createdAt: Date.now()
    }
    const next = await store.update((d) => {
      d.folders.push(folder)
    })
    emitWorkspace(ctx, next)
    return folder
  })

  handle<Folder>(IPC.foldersUpdate, async (_e, rawId, rawPatch) => {
    const id = idSchema.parse(rawId)
    const patch = updateFolderPatchSchema.parse(rawPatch ?? {})
    findFolder(id)
    let updated: Folder | null = null
    const next = await store.update((d) => {
      const f = d.folders.find((x) => x.id === id)
      if (!f) return
      if (patch.name !== undefined) f.name = patch.name
      if (patch.isCollapsed !== undefined) f.isCollapsed = patch.isCollapsed
      if (patch.sortOrder !== undefined) f.sortOrder = patch.sortOrder
      updated = { ...f }
    })
    emitWorkspace(ctx, next)
    if (!updated) throw new Error(`Folder tidak ditemukan: ${id}`)
    return updated
  })

  handle<void>(IPC.foldersDelete, async (_e, rawId) => {
    const id = idSchema.parse(rawId)
    findFolder(id)
    const next = await store.update((d) => {
      d.folders = d.folders.filter((f) => f.id !== id)
      // Profil di dalamnya pindah ke root.
      for (const p of d.profiles) {
        if (p.folderId === id) {
          p.folderId = null
          p.updatedAt = Date.now()
        }
      }
    })
    emitWorkspace(ctx, next)
  })

  handle<void>(IPC.foldersShowContextMenu, (_e, rawId) => {
    const id = idSchema.parse(rawId)
    findFolder(id)
    showFolderContextMenu(menuDeps, id)
  })

  // -------------------------------------------------------------------------
  // View
  // -------------------------------------------------------------------------

  handle<void>(IPC.viewActivate, async (_e, rawId) => {
    const id = idSchema.parse(rawId)
    const profile = findProfile(id)
    await activateAndPersist(profile)
  })

  handle<void>(IPC.viewSyncBounds, (_e, rawBounds) => {
    const bounds = boundsSchema.parse(rawBounds ?? null)
    views.setBounds(bounds)
  })

  handle<OverlayResult>(IPC.viewSetOverlayMode, async (_e, active) => {
    if (typeof active !== 'boolean') throw new Error('Overlay mode harus boolean')
    return views.setOverlayMode(active)
  })

  handle<void>(IPC.viewNavigate, (_e, rawAction) => {
    views.navigate(navigateActionSchema.parse(rawAction))
  })

  handle<void>(IPC.viewSetZoom, (_e, rawZoom) => {
    views.setZoom(zoomSchema.parse(rawZoom))
  })

  handle<void>(IPC.viewHibernate, (_e, rawId) => {
    const id = idSchema.parse(rawId)
    findProfile(id)
    views.hibernate(id)
  })

  handle<{ count: number }>(IPC.viewHibernateAllInactive, () => {
    let count = 0
    for (const id of views.getInactiveLiveIds()) {
      if (views.hibernate(id)) count++
    }
    return { count }
  })

  // -------------------------------------------------------------------------
  // Util internal (dipakai index.ts)
  // -------------------------------------------------------------------------
}

export { emitRuntime, emitUiCommand, emitWorkspace }
