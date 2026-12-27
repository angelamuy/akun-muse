import { BrowserWindow } from 'electron'
import { MAIN_WINDOW_HEIGHT, MAIN_WINDOW_MIN_HEIGHT, MAIN_WINDOW_MIN_WIDTH, MAIN_WINDOW_WIDTH } from '../shared/constants'

/**
 * Membuat BrowserWindow utama yang dioptimalkan untuk Windows 10/11.
 * Renderer berjalan dengan contextIsolation, sandbox, tanpa nodeIntegration.
 */
export function createMainWindow(preloadPath: string, iconPath?: string): BrowserWindow {
  const win = new BrowserWindow({
    width: MAIN_WINDOW_WIDTH,
    height: MAIN_WINDOW_HEIGHT,
    minWidth: MAIN_WINDOW_MIN_WIDTH,
    minHeight: MAIN_WINDOW_MIN_HEIGHT,
    show: false,
    title: 'Akun Muse',
    backgroundColor: '#09090B',
    autoHideMenuBar: true,
    icon: iconPath,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false
    }
  })

  win.once('ready-to-show', () => win.show())
  win.setMenuBarVisibility(false)
  return win
}
