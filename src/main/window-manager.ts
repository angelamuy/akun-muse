import { BrowserWindow } from 'electron'
import { MAIN_WINDOW_HEIGHT, MAIN_WINDOW_MIN_HEIGHT, MAIN_WINDOW_MIN_WIDTH, MAIN_WINDOW_WIDTH } from '../shared/constants'
import type { WindowStateRecord } from './db/database'

export interface MainWindowOptions {
  preloadPath: string
  iconPath?: string
  initialState?: WindowStateRecord | null
  onStateChange?: (state: WindowStateRecord) => void
  onMinimize?: () => void
  onBeforeClose?: () => boolean // return true to allow close, false to intercept
}

/**
 * BrowserWindow utama dengan persistensi posisi/ukuran, sandbox ketat,
 * serta intercept minimize/close untuk hibernasi aman (HB-01) dan konfirmasi keluar (RC-01).
 */
export function createMainWindow(opts: MainWindowOptions): BrowserWindow {
  const st = opts.initialState
  const win = new BrowserWindow({
    x: st?.x ?? undefined,
    y: st?.y ?? undefined,
    width: st?.width ?? MAIN_WINDOW_WIDTH,
    height: st?.height ?? MAIN_WINDOW_HEIGHT,
    minWidth: MAIN_WINDOW_MIN_WIDTH,
    minHeight: MAIN_WINDOW_MIN_HEIGHT,
    show: false,
    title: 'Akun Muse',
    backgroundColor: '#101214',
    autoHideMenuBar: true,
    icon: opts.iconPath,
    webPreferences: {
      preload: opts.preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false
    }
  })

  if (st?.isMaximized) win.maximize()
  win.once('ready-to-show', () => win.show())
  win.setMenuBarVisibility(false)

  let saveTimer: NodeJS.Timeout | null = null
  const persistState = (): void => {
    if (win.isDestroyed()) return
    const isMaximized = win.isMaximized()
    const b = isMaximized ? win.getNormalBounds() : win.getBounds()
    opts.onStateChange?.({ x: b.x, y: b.y, width: b.width, height: b.height, isMaximized })
  }
  const schedulePersist = (): void => {
    if (saveTimer) clearTimeout(saveTimer)
    saveTimer = setTimeout(persistState, 300)
  }

  win.on('resize', schedulePersist)
  win.on('move', schedulePersist)
  win.on('maximize', schedulePersist)
  win.on('unmaximize', schedulePersist)
  win.on('minimize', () => opts.onMinimize?.())

  win.on('close', (event) => {
    persistState()
    if (opts.onBeforeClose && !opts.onBeforeClose()) {
      event.preventDefault()
    }
  })

  return win
}
