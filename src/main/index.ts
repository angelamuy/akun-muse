import { existsSync, promises as fs } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { app, BrowserWindow, Menu, net, powerMonitor, protocol, nativeTheme } from 'electron'
import { DATA_ROOT_NAME, DATA_VERSION_DIR, MIN_FREE_DISK_BYTES } from '../shared/constants'
import { buildCleanUserAgent, SessionManager } from './session-manager'
import { BackupManager } from './core/backup-manager'
import { SanitizedLogger } from './core/logger'
import { MediaManager } from './core/media-manager'
import { MigrationManager } from './core/migration-manager'
import { PackageBuilder } from './core/package-builder'
import { ResourceMonitor } from './core/resource-monitor'
import { AppDatabase } from './db/database'
import {
  computeExitRisks,
  emitMetrics,
  emitRuntime,
  emitSnapshotChanged,
  emitUiCommand,
  registerIpcHandlers,
  type IpcContext
} from './ipc-handlers'
import { ViewManager } from './view-manager'
import { createMainWindow } from './window-manager'
import type { AppSettings } from '../shared/types'

// Skema aman untuk streaming preview <video> / <img> / <audio> lokal tanpa mematikan sandbox
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'muse-vault',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true
    }
  }
])

// Direktori data persisten v2 dipertahankan agar profil Muse 1 & Muse 2 tetap utuh
const legacyAppDataDir = join(app.getPath('appData'), DATA_ROOT_NAME)
const localAppDataBase = process.env.LOCALAPPDATA || app.getPath('appData')
const dataRoot = join(localAppDataBase, DATA_ROOT_NAME, DATA_VERSION_DIR)

app.setName(DATA_ROOT_NAME)
app.setPath('userData', dataRoot)
app.setPath('sessionData', join(dataRoot, 'runtime'))
app.userAgentFallback = buildCleanUserAgent(app.userAgentFallback)

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
}

let mainWindow: BrowserWindow | null = null
let db: AppDatabase | null = null
let views: ViewManager | null = null
let resources: ResourceMonitor | null = null
let ctx: IpcContext | null = null
let allowExitNow = false

function getWindow(): BrowserWindow | null {
  return mainWindow && !mainWindow.isDestroyed() ? mainWindow : null
}

function applyTheme(theme: AppSettings['theme']): void {
  nativeTheme.themeSource = theme
}

async function cleanDisposableCache(): Promise<void> {
  const dlCache = join(dataRoot, 'cache', 'downloads')
  await fs.rm(dlCache, { recursive: true, force: true }).catch(() => undefined)
}

async function bootstrap(): Promise<void> {
  await app.whenReady()
  Menu.setApplicationMenu(null)
  await fs.mkdir(dataRoot, { recursive: true })
  await cleanDisposableCache()

  db = new AppDatabase(join(dataRoot, 'db', 'akun-muse.sqlite'))
  const openRes = db.open()
  const settings: AppSettings = openRes.corrupted
    ? {
        theme: 'dark',
        language: 'id',
        sidebarCompact: false,
        performanceMode: 'balanced',
        baseUrl: 'https://muse.ai',
        customMediaDir: null,
        assistDockOpen: true
      }
    : db.getSettings()
  applyTheme(settings.theme)

  const logger = new SanitizedLogger(join(dataRoot, 'logs'))
  void logger.pruneOldLogs()
  void logger.log('app.start')

  const backups = new BackupManager(db, join(dataRoot, 'backups'))
  const migration = new MigrationManager(db, backups, legacyAppDataDir)
  const media = new MediaManager(db, settings.customMediaDir || join(dataRoot, 'media'))
  const packages = new PackageBuilder(db, media)

  // Stream aman aset Galeri & Referensi ke renderer (mendukung <video> Range / seeking)
  protocol.handle('muse-vault', (request) => {
    try {
      const url = new URL(request.url)
      if (url.hostname !== 'media') return new Response('Not found', { status: 404 })
      const mediaId = decodeURIComponent(url.pathname.replace(/^\/+/, ''))
      if (!db || db.isCorrupted()) return new Response('DB unavailable', { status: 503 })
      const rec = db.getMediaById(mediaId)
      if (!rec) return new Response('Media not found', { status: 404 })
      const fullPath = media.resolveFullPath(rec.relativePath)
      if (!existsSync(fullPath)) return new Response('File missing', { status: 404 })
      return net.fetch(pathToFileURL(fullPath).toString())
    } catch {
      return new Response('Bad request', { status: 400 })
    }
  })

  const sessions = new SessionManager({
    partitionsDir: join(dataRoot, 'runtime', 'Partitions'),
    onDownloadStart: (profileId) => views?.setDownloadActive(profileId, true),
    onDownloadEnd: (profileId, result) => {
      views?.setDownloadActive(profileId, false)
      if (result.ok && result.tempPath) {
        const activeProjectId = views?.getActiveProject(profileId) ?? null
        void media
          .finalizeDownloadedFile(result.tempPath, result.fileName, profileId, activeProjectId, result.expectedSize)
          .then((saved) => {
            if (!saved.ok || !saved.item) return
            if (activeProjectId && saved.item.mediaKind === 'video' && db && !db.isCorrupted()) {
              db.linkOutputMediaToProject(saved.item.id, activeProjectId)
              views?.setRendering(profileId, false, null)
              if (ctx) {
                emitUiCommand(ctx, {
                  type: 'toast',
                  message: `Video “${saved.item.originalName}” selesai diunduh & tertaut ke proyek!`,
                  tone: 'success'
                })
                emitSnapshotChanged(ctx)
              }
              return
            }
            if (ctx) {
              emitUiCommand(ctx, {
                type: 'toast',
                message: `Hasil “${saved.item.originalName}” tersimpan ke Galeri.`,
                tone: 'success'
              })
              emitSnapshotChanged(ctx)
            }
          })
          .catch(() => undefined)
      } else if (ctx && !openRes.corrupted) {
        emitUiCommand(ctx, {
          type: 'toast',
          message: `Unduhan “${result.fileName}” terputus atau ruang disk tidak cukup.`,
          tone: 'error'
        })
      }
    },
    canAutoDownload: (expectedSize) => {
      const free = resources?.getMetrics().diskFreeBytes ?? null
      if (free === null) return true
      return free - Math.max(0, expectedSize) >= MIN_FREE_DISK_BYTES
    }
  })

  if (!openRes.corrupted) {
    const autoMig = await migration.autoImportLegacyOnFirstLaunch().catch(() => null)
    if (autoMig && autoMig.importedCount > 0) {
      void logger.log('migration.auto_v1')
    }
    await sessions.purgeStalePartitions(db.listProfiles().map((p) => p.id))
    // Sinkronkan status login hanya dari metadata cookie (tanpa membaca nilai cookie)
    for (const p of db.listProfiles()) {
      if (p.authState !== 'authenticated') {
        const hasAuth = await sessions.detectAuthenticatedFromCookies(p.id)
        if (hasAuth) {
          db.setProfileAuthState(p.id, 'authenticated')
        }
      }
    }
  }

  views = new ViewManager({
    getWindow,
    sessions,
    getBaseUrl: () => (db && !db.isCorrupted() ? db.getSettings().baseUrl : 'https://muse.ai'),
    getProfileAlias: (id) => (db && !db.isCorrupted() ? (db.getProfile(id)?.alias ?? 'Akun') : 'Akun'),
    getResourceSnapshot: () => {
      const m = resources?.getMetrics()
      return {
        pressure: m?.pressure ?? 'normal',
        systemFreeRamGiB: m?.systemFreeRamGiB ?? 4,
        estimatedPageCostMB: m?.estimatedPageCostMB ?? 220
      }
    },
    onRuntimeUpdate: (profileId, status) => {
      if (ctx) emitRuntime(ctx, profileId, status)
    },
    onProfilePersist: (profileId, patch) => {
      if (!db || db.isCorrupted()) return
      try {
        db.updateProfile(profileId, patch)
      } catch {
        // ignore if deleted concurrently
      }
    },
    onAuthStateDetected: (profileId, state) => {
      if (!db || db.isCorrupted()) return
      try {
        const current = db.getProfile(profileId)
        if (!current || current.authState === state) return
        db.setProfileAuthState(profileId, state)
        if (ctx) emitSnapshotChanged(ctx)
      } catch {
        // ignore
      }
    },
    onShortcut: (cmd) => {
      if (ctx) emitUiCommand(ctx, cmd)
    }
  })

  resources = new ResourceMonitor({
    dataRoot,
    getAppMetrics: () => app.getAppMetrics(),
    getLiveCounts: () => views!.getLiveCounts(),
    isOnline: () => net.isOnline(),
    onCriticalPressure: () => {
      const released = views?.hibernateAllSafeHidden(false) ?? 0
      if (released > 0) void logger.log('pressure.critical_hibernate')
    },
    onUpdate: (metrics) => {
      if (ctx) emitMetrics(ctx, metrics)
    }
  })

  const preloadPath = join(__dirname, '../preload/index.js')
  const iconPath = join(__dirname, '../../resources/icon.png')
  mainWindow = createMainWindow({
    preloadPath,
    iconPath: existsSync(iconPath) ? iconPath : undefined,
    initialState: openRes.corrupted ? null : db.getWindowState(),
    onStateChange: (st) => {
      if (db && !db.isCorrupted()) db.setWindowState(st)
    },
    onMinimize: () => {
      views?.hibernateAllSafeHidden(true)
    },
    onBeforeClose: () => {
      if (allowExitNow || !ctx) return true
      const risks = computeExitRisks(ctx)
      if (risks.length === 0) return true
      emitUiCommand(ctx, { type: 'open-exit-confirm', risks })
      return false
    }
  })

  ctx = {
    dataRoot,
    db,
    sessions,
    views,
    resources,
    backups,
    media,
    packages,
    logger,
    getWindow,
    allowCloseOnce: () => {
      allowExitNow = true
    },
    applyTheme
  }
  registerIpcHandlers(ctx)

  resources.start()
  powerMonitor.on('resume', () => {
    void resources?.sample()
    if (ctx) emitSnapshotChanged(ctx)
  })

  if (!openRes.corrupted) {
    setTimeout(() => {
      void backups.maybeRunScheduledAutoBackup().then((rec) => {
        if (rec && ctx) emitSnapshotChanged(ctx)
      })
    }, 8_000)
  }

  // Cinema Studio dibuka pertama tanpa memuat halaman Muse agar startup instan & hemat RAM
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
  resources?.stop()
  views?.destroyAll(true)
  db?.close()
})

if (gotLock) {
  void bootstrap().catch((err) => {
    console.error('[Akun Muse] Gagal memulai aplikasi:', err)
    app.exit(1)
  })
}
