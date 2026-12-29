import {
  shell,
  type BrowserWindow,
  type BrowserWindowConstructorOptions,
  type Session,
  type WindowOpenHandlerResponse
} from 'electron'
import { OAUTH_POPUP_HEIGHT, OAUTH_POPUP_WIDTH } from '../shared/constants'
import { isAllowedExternalUrl, isAllowedPopupUrl, isHttpOrBlankUrl } from '../shared/url-policy'

function safeOpenExternal(rawUrl: string): void {
  if (isAllowedExternalUrl(rawUrl)) {
    void shell.openExternal(rawUrl).catch(() => undefined)
  }
}

export interface PopupManagerDeps {
  getWindow: () => BrowserWindow | null
  onPopupCountChange?: (profileId: string, count: number) => void
}

/**
 * Mengelola siklus hidup popup OAuth terisolasi per profil dan pengalihan
 * tautan eksternal aman ke browser default Windows.
 */
export class PopupManager {
  private readonly popups = new Map<string, Set<BrowserWindow>>()
  private readonly deps: PopupManagerDeps

  constructor(deps: PopupManagerDeps) {
    this.deps = deps
  }

  getPopupCount(profileId: string): number {
    return this.popups.get(profileId)?.size ?? 0
  }

  createWindowOpenHandler(url: string): WindowOpenHandlerResponse {
    if (isAllowedPopupUrl(url)) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: this.buildPopupOptions()
      }
    }
    safeOpenExternal(url)
    return { action: 'deny' }
  }

  attach(profileId: string, popup: BrowserWindow, ses: Session): void {
    popup.setMenuBarVisibility(false)
    popup.webContents.setUserAgent(ses.getUserAgent())

    let set = this.popups.get(profileId)
    if (!set) {
      set = new Set<BrowserWindow>()
      this.popups.set(profileId, set)
    }
    set.add(popup)
    this.deps.onPopupCountChange?.(profileId, set.size)

    popup.webContents.on('will-navigate', (event, nextUrl) => {
      if (!isHttpOrBlankUrl(nextUrl)) {
        event.preventDefault()
      }
    })

    popup.webContents.setWindowOpenHandler(({ url: nextUrl }) => this.createWindowOpenHandler(nextUrl))
    popup.webContents.on('did-create-window', (nestedPopup) => {
      this.attach(profileId, nestedPopup, ses)
    })

    popup.on('closed', () => {
      const current = this.popups.get(profileId)
      if (!current) return
      current.delete(popup)
      const count = current.size
      if (count === 0) this.popups.delete(profileId)
      this.deps.onPopupCountChange?.(profileId, count)
    })
  }

  closeForProfile(profileId: string): void {
    const set = this.popups.get(profileId)
    if (!set) return
    this.popups.delete(profileId)
    for (const popup of [...set]) {
      if (!popup.isDestroyed()) popup.destroy()
    }
    this.deps.onPopupCountChange?.(profileId, 0)
  }

  destroyAll(): void {
    for (const profileId of [...this.popups.keys()]) {
      this.closeForProfile(profileId)
    }
    this.popups.clear()
  }

  private buildPopupOptions(): BrowserWindowConstructorOptions {
    const parent = this.deps.getWindow()
    return {
      width: OAUTH_POPUP_WIDTH,
      height: OAUTH_POPUP_HEIGHT,
      parent: parent ?? undefined,
      modal: false,
      title: 'Login',
      autoHideMenuBar: true,
      backgroundColor: '#FFFFFF',
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        spellcheck: false
      }
    }
  }
}
