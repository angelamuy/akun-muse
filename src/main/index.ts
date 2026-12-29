import { existsSync, mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { app, BrowserWindow, Menu, Notification, nativeTheme, net, powerMonitor, safeStorage } from 'electron'
import { DATA_ROOT_NAME, DATA_VERSION_DIR } from '../shared/constants'
import type { AppSettings, ThemeMode } from '../shared/types'
import { BackupManager } from './core/backup-manager'
import type { DpapiProvider } from './core/crypto-helper'
import { SanitizedLogger } from './core/logger'
import { MediaManager } from './core/media-manager'
import { MigrationManager } from './core/migration-manager'
import { NotificationManager } from './core/notification-manager'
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
import { buildCleanUserAgent, SessionManager } from './session-manager'
import { ViewManager } from './view-manager'
import { createMainWindow } from './window-manager'

// ---------------------------------------------------------------------------
// DT-01 & AR-03: Akar data v2 di %LOCALAPPDATA%\Akun Muse\v2, terpisah dari
// instalasi lama %APPDATA%\Akun Muse. Wajib diset sebelum single-instance lock.
// ---------------------------------------------------------------------------
const legacyAppDataDir = join(app.getPath('appData'), DATA_ROOT_NAME)
const localAppData = process.env['LOCALAPPDATA'] || app.getPath('appData')
const dataRoot = join(localAppData, DATA_ROOT_NAME, DATA_VERSION_DIR)
mkdirSync(dataRoot, { recursive: true })
mkdirSync(join(dataRoot, 'db'), { recursive: true })
mkdirSync(join(dataRoot, 'runtime', 'Partitions'), { recursive: true })
mkdirSync(join(dataRoot, 'media'), { recursive: true })
mkdirSync(join(dataRoot, 'backups'), { recursive: true })
mkdirSync(join(dataRoot, 'cache'), { recursive: true })
mkdirSync(join(dataRoot, 'logs'), { recursive: true })

app.setName(DATA_ROOT_NAME)
app.setAppUserModelId('com.akunmuse.app')
app.setPath('userData', dataRoot)
app.setPath('sessionData', join(dataRoot, 'runtime'))
app.userAgentFallback = buildCleanUserAgent(app.userAgentFallback)

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
}

let mainWindow: BrowserWindow | null = null
let ctx: IpcContext | null = null
let db: AppDatabase | null = null
let views: ViewManager | null = null
let resources: ResourceMonitor | null = null
let allowExitNow = false

const getWindow = (): BrowserWindow | null => (mainWindow && !mainWindow.isDestroyed() ? mainWindow : null)

function applyTheme(theme: ThemeMode): void {
  nativeTheme.themeSource = theme
}

function cleanDisposableCache(): void {
  try {
    rmSync(join(dataRoot, 'cache', 'downloads'), { recursive: true, force: true })
    mkdirSync(join(dataRoot, 'cache', 'downloads'), { recursive: true })
  } catch {
    // ignore
  }
}

async function bootstrap(): Promise<void> {
  await app.whenReady()
  Menu.setApplicationMenu(null)
  cleanDisposableCache()

  const dpapi: DpapiProvider = {
    isAvailable: () => safeStorage.isEncryptionAvailable(),
    encrypt: (plain) => safeStorage.encryptString(plain),
    decrypt: (cipher) => safeStorage.decryptString(cipher)
  }

  db = new AppDatabase(join(dataRoot, 'db', 'akun-muse.sqlite'), { dpapi })
  const openRes = db.open()
  const settings: AppSettings = openRes.corrupted
    ? {
        theme: 'system',
        language: 'id',
        sidebarCompact: false,
        performanceMode: 'balanced',
        notificationsEnabled: true,
        autoUpdateCheck: false,
        baseUrl: 'https://muse.ai',
        customMediaDir: null,
        allowOfficialAutoSwitch: false
      }
    : db.getSettings()
  applyTheme(settings.theme)

  const logger = new SanitizedLogger(join(dataRoot, 'logs'))
  void logger.pruneOldLogs()
  void logger.log('app.start')

  const backups = new BackupManager(db, join(dataRoot, 'backups'))
  const migration = new MigrationManager(db, backups, legacyAppDataDir)
  const media = new MediaManager(db, settings.customMediaDir || join(dataRoot, 'media'))

  let notifications: NotificationManager
  const sessions = new SessionManager({
    partitionsDir: join(dataRoot, 'runtime', 'Partitions'),
    onDownloadStart: (profileId) => views?.setDownloadActive(profileId, true),
    onDownloadEnd: (profileId, result) => {
      views?.setDownloadActive(profileId, false)
      if (result.ok && result.tempPath) {
        void media
          .finalizeDownloadedFile(result.tempPath, result.fileName, profileId, result.expectedSize)
          .then(() => {
            if (ctx) emitSnapshotChanged(ctx)
          })
          .catch(() => undefined)
      } else if (ctx && !openRes.corrupted) {
        notifications.notify({
          profileId,
          eventType: 'recovery',
          dedupKey: `dl_interrupted:${profileId}:${Date.now()}`,
          windowsTitle: 'Unduhan terputus',
          windowsBody: 'Satu unduhan tidak selesai dan tidak dianggap lengkap.',
          inAppDetail: `Unduhan pada profil “${db?.getProfile(profileId)?.alias ?? 'akun'}” terputus atau ruang penyimpanan kurang.`,
          actionLabel: 'Buka Aktivitas',
          actionTarget: { screen: 'activity', tab: 'results' }
        })
      }
    },
    canAutoDownload: (expectedSize) => {
      const free = resources?.getMetrics().diskFreeBytes ?? null
      if (free === null) return true
      return free - Math.max(0, expectedSize) >= 15_000_000_000
    }
  })

  if (!openRes.corrupted) {
    const autoMig = await migration.autoImportLegacyOnFirstLaunch().catch(() => null)
    if (autoMig && autoMig.importedCount > 0) {
      void logger.log('migration.auto_v1')
    }
    await sessions.purgeStalePartitions(db.listProfiles().map((p) => p.id))
    const recoveredCount = db.recoverPendingSendingJobsOnStartup()
    if (recoveredCount > 0) void logger.log('recovery.uncertain_jobs')
    db.runRetentionAndRollup()
    // Sinkronkan status login awal hanya dari metadata cookie (tanpa membaca nilai cookie)
    for (const p of db.listProfiles()) {
      if (p.authState !== 'authenticated') {
        const hasAuth = await sessions.detectAuthenticatedFromCookies(p.id)
        if (hasAuth) {
          db.setProfileAuthState(p.id, 'authenticated')
          db.resolveActivitiesByType('login_required', p.id)
        }
      }
    }
    if (db.listProfiles().every((p) => p.authState !== 'login_required')) {
      db.resolveActivitiesByType('login_required')
    }
  }

  views = new ViewManager({
    getWindow,
    sessions,
    getBaseUrl: () => (db && !db.isCorrupted() ? db.getSettings().baseUrl : 'https://muse.ai'),
    getProfileAlias: (id) => (db && !db.isCorrupted() ? (db.getProfile(id)?.alias ?? 'Akun') : 'Akun'),
    getActiveJobsForProfile: (id) =>
      db && !db.isCorrupted()
        ? db.listJobs().filter((j) => j.profileId === id && ['sending', 'processing', 'needs_action', 'uncertain'].includes(j.status))
        : [],
    isK4Verified: () => false,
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
        if (state === 'authenticated') {
          db.resolveActivitiesByType('login_required', profileId)
          if (db.listProfiles().every((p) => p.authState !== 'login_required')) {
            db.resolveActivitiesByType('login_required')
          }
        }
        if (ctx) emitSnapshotChanged(ctx)
      } catch {
        // ignore if deleted concurrently
      }
    },
    onShortcut: (cmd) => {
      if (ctx) emitUiCommand(ctx, cmd)
    }
  })

  notifications = new NotificationManager({
    db,
    isWindowsNotifEnabled: () => !db?.isCorrupted() && Boolean(db?.getSettings().notificationsEnabled) && Notification.isSupported(),
    showSystemNotification: ({ title, body, onClick }) => {
      const n = new Notification({ title, body })
      n.on('click', () => {
        const win = getWindow()
        if (win) {
          if (win.isMinimized()) win.restore()
          win.focus()
        }
        onClick()
      })
      n.show()
    },
    onNavigate: (target) => {
      if (ctx) emitUiCommand(ctx, { type: 'navigate', screen: target.screen, profileId: target.profileId, focusTab: target.tab, jobId: target.jobId })
    },
    onActivityAdded: () => {
      if (ctx) emitSnapshotChanged(ctx)
    }
  })

  resources = new ResourceMonitor({
    dataRoot,
    getAppMetrics: () => app.getAppMetrics(),
    getLiveCounts: () => views!.getLiveCounts(),
    isOnline: () => net.isOnline(),
    getDiskWarnLatched: () => !db?.isCorrupted() && db?.getMeta('disk_warn_latched') === '1',
    setDiskWarnLatched: (warned) => {
      if (db && !db.isCorrupted()) {
        db.setMeta('disk_warn_latched', warned ? '1' : '0')
        if (!warned) {
          db.resolveActivitiesByType('disk_low')
          if (ctx) emitSnapshotChanged(ctx)
        }
      }
    },
    onDiskLowWarning: (freeBytes) => {
      if (!db || db.isCorrupted()) return
      const gb = (freeBytes / 1_000_000_000).toFixed(1)
      notifications.notify({
        profileId: null,
        eventType: 'disk_low',
        dedupKey: `disk_low:${new Date().toISOString().slice(0, 10)}:${gb}`,
        windowsTitle: 'Ruang penyimpanan rendah',
        windowsBody: `Sisa ruang volume data sekitar ${gb} GB (< 15 GB).`,
        inAppDetail: `Ruang kosong volume data tinggal ${gb} GB. Penyalinan dan unduhan otomatis baru dihentikan sementara.`,
        actionLabel: 'Kelola penyimpanan',
        actionTarget: { screen: 'settings' }
      })
    },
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
      // HB-01: Lepas halaman aman segera saat jendela diminimalkan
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
    notifications,
    logger,
    getWindow,
    allowCloseOnce: () => {
      allowExitNow = true
    },
    applyTheme
  }
  registerIpcHandlers(ctx)

  // NT-02: Gabungkan peringatan login saat mulai menjadi satu notifikasi
  if (!openRes.corrupted) {
    const needLogin = db.listProfiles().filter((p) => p.authState === 'login_required')
    if (needLogin.length > 0) {
      notifications.notify({
        profileId: null,
        eventType: 'login_required',
        dedupKey: `startup_login:${new Date().toISOString().slice(0, 10)}:${needLogin.length}`,
        windowsTitle: 'Profil perlu login',
        windowsBody: `${needLogin.length} profil memerlukan login ulang.`,
        inAppDetail: `Terdapat ${needLogin.length} profil berstatus LOGIN REQUIRED. Gunakan filter di Dashboard untuk meninjau.`,
        actionLabel: 'Lihat daftar',
        actionTarget: { screen: 'dashboard' }
      })
    }
  }

  // Bersihkan peringatan disk_low lama jika kondisi disk saat ini sudah aman
  if (!openRes.corrupted && db.getMeta('disk_warn_latched') !== '1') {
    const initialMetrics = await resources.sample().catch(() => null)
    if (initialMetrics && !initialMetrics.diskWarningActive) {
      db.resolveActivitiesByType('disk_low')
    }
  }
  resources.start()
  powerMonitor.on('resume', () => {
    void resources?.sample()
    if (ctx) emitSnapshotChanged(ctx)
  })

  // BK-02: Jalankan cadangan otomatis harian setelah aplikasi mulai (tanpa menghalangi Dashboard)
  if (!openRes.corrupted) {
    setTimeout(() => {
      void backups.maybeRunScheduledAutoBackup().then((rec) => {
        if (rec && ctx) emitSnapshotChanged(ctx)
      })
    }, 8_000)
  }

  // Dashboard-first: JANGAN memuat halaman Muse apa pun saat startup (NF-02, NF-03)!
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
  db?.close(true)
})

if (gotLock) {
  void bootstrap().catch((err) => {
    console.error('[Akun Muse] Gagal memulai aplikasi:', err)
    app.quit()
  })
}
