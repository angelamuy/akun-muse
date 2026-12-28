import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { app, BrowserWindow, Menu, nativeTheme } from 'electron'
import { emitRuntime, emitUiCommand, emitWorkspace, registerIpcHandlers, type IpcContext } from './ipc-handlers'
import { HibernateManager } from './hibernate-manager'
import { buildCleanUserAgent, SessionManager } from './session-manager'
import { StoreManager } from './store-manager'
import { ViewManager } from './view-manager'
import { createMainWindow } from './window-manager'
import type { Profile } from '../shared/types'

// ---------------------------------------------------------------------------
// Identitas app, path userData (%APPDATA%/Akun Muse), dan Clean UA fallback
// wajib diset sebelum requestSingleInstanceLock() dan app.whenReady().
// ---------------------------------------------------------------------------
app.setName('Akun Muse')
app.setAppUserModelId('com.akunmuse.app')
const userData = join(app.getPath('appData'), 'Akun Muse')
mkdirSync(userData, { recursive: true })
app.setPath('userData', userData)
app.setPath('sessionData', userData)
app.userAgentFallback = buildCleanUserAgent(app.userAgentFallback)

// Single Instance Lock — cegah dua jendela menulis JSON bersamaan.
const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
}

let mainWindow: BrowserWindow | null = null
let ctx: IpcContext | null = null
let store: StoreManager | null = null
let views: ViewManager | null = null
let hibernate: HibernateManager | null = null

const getWindow = (): BrowserWindow | null => (mainWindow && !mainWindow.isDestroyed() ? mainWindow : null)

function applyTheme(theme: 'light' | 'dark' | 'system'): void {
  nativeTheme.themeSource = theme
}

async function bootstrap(): Promise<void> {
  await app.whenReady()
  Menu.setApplicationMenu(null)

  store = new StoreManager({ dir: userData })
  const loaded = await store.load()
  applyTheme(loaded.data.settings.theme)

  // Sinkronkan tema setiap pengaturan berubah.
  store.onChange = (data) => applyTheme(data.settings.theme)

  const sessions = new SessionManager({ partitionsDir: join(userData, 'Partitions') })

  // Sapu partisi milik profil yang sudah dihapus (dan sisa `.deleting-*`)
  // sebelum sesi apa pun dibuat, saat belum ada handle Chromium yang mengunci.
  await sessions.purgeStalePartitions(loaded.data.profiles.map((p) => p.id))

  const preloadPath = join(__dirname, '../preload/index.js')
  const iconPath = join(__dirname, '../../resources/icon.png')
  const hasIcon = existsSync(iconPath)

  mainWindow = createMainWindow(preloadPath, hasIcon ? iconPath : undefined)

  views = new ViewManager({
    getWindow,
    sessions,
    getBaseUrl: () => store?.getData().settings.baseUrl ?? 'https://muse.ai',
    onRuntimeUpdate: (profileId, status) => {
      if (ctx) emitRuntime(ctx, profileId, status)
    },
    onProfilePersist: (profileId, patch) => {
      void store!
        .update((d) => {
          const p = d.profiles.find((x) => x.id === profileId)
          if (!p) return
          if (patch.lastUrl !== undefined) p.lastUrl = patch.lastUrl
          if (patch.zoomFactor !== undefined) p.zoomFactor = patch.zoomFactor
          if (patch.lastOpenedAt !== undefined) p.lastOpenedAt = patch.lastOpenedAt
          p.updatedAt = Date.now()
        })
        .then((data) => {
          if (ctx) emitWorkspace(ctx, data)
        })
        .catch(() => undefined)
    },
    onShortcut: (cmd) => {
      if (ctx) emitUiCommand(ctx, cmd)
    }
  })

  hibernate = new HibernateManager({
    getLiveIds: () => views!.getLiveIds(),
    getActiveId: () => views!.getActiveId(),
    getLastActiveAt: () => views!.getLastActiveAt(),
    getTimeoutMs: () => store!.getData().settings.defaultHibernateMinutes * 60_000,
    getMaxActiveViews: () => store!.getData().settings.maxActiveViews,
    hibernate: (id) => views!.hibernate(id)
  })

  ctx = { store, sessions, views, hibernate, getWindow }
  registerIpcHandlers(ctx)

  // Lazy startup: hanya profil terakhir yang aktif yang dimuat.
  mainWindow.webContents.once('did-finish-load', () => {
    const lastId = store!.getData().lastActiveProfileId
    const last: Profile | undefined = store!.getData().profiles.find((p) => p.id === lastId)
    if (last) {
      views!.activate(last)
      hibernate!.enforceCap()
    }
  })

  hibernate.start()

  // Muat renderer (dev server atau file hasil build).
  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (devUrl) {
    await mainWindow.loadURL(devUrl)
  } else {
    await mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

app.on('second-instance', () => {
  const win = getWindow()
  if (win) {
    if (win.isMinimized()) win.restore()
    win.focus()
  }
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('before-quit', () => {
  hibernate?.stop()
  views?.destroyAll(true)
})

app.on('will-quit', (event) => {
  if (!store) return
  event.preventDefault()
  const s = store
  store = null
  void s.flush().finally(() => app.exit(0))
})

if (gotLock) {
  void bootstrap().catch((err) => {
    console.error('[Akun Muse] Gagal memulai aplikasi:', err)
    app.quit()
  })
}
