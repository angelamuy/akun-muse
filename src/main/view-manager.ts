import { BrowserWindow, WebContentsView, shell, type Session, type WebContents } from 'electron'
import {
  AUTH_POPUP_HOSTS,
  OAUTH_POPUP_HEIGHT,
  OAUTH_POPUP_WIDTH,
  clampZoom
} from '../shared/constants'
import type {
  NavigateAction,
  OverlayResult,
  Profile,
  ProfileRuntimeStatus,
  RuntimeMap,
  ViewBounds
} from '../shared/types'
import type { SessionManager } from './session-manager'

export interface ViewManagerDeps {
  getWindow: () => BrowserWindow | null
  sessions: SessionManager
  getBaseUrl: () => string
  /** Dipanggil setiap status runtime satu profil berubah. */
  onRuntimeUpdate: (profileId: string, status: ProfileRuntimeStatus) => void
  /** Dipanggil saat URL/zoom/lastOpenedAt profil perlu dipersist. */
  onProfilePersist: (profileId: string, patch: Partial<Pick<Profile, 'lastUrl' | 'zoomFactor' | 'lastOpenedAt'>>) => void
}

interface LiveView {
  view: WebContentsView
  profileId: string
  lastActiveAt: number
  crashed: boolean
  loading: boolean
  currentUrl: string
  canGoBack: boolean
  canGoForward: boolean
  lastOpenedAt: number | null
  /** Timer debounce penyimpanan URL. */
  urlSaveTimer: NodeJS.Timeout | null
}

/** Host `muse.ai` (termasuk subdomain) atau domain auth OAuth yang diizinkan. */
export function isAuthOrMuseUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl)
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false
    const host = u.hostname.toLowerCase()
    if (host === 'muse.ai' || host.endsWith('.muse.ai')) return true
    return AUTH_POPUP_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))
  } catch {
    return false
  }
}

/**
 * Mengelola pool `WebContentsView` (satu per profil aktif), sinkronisasi bounds,
 * overlay bridge (sembunyikan view saat modal terbuka + snapshot blur), dan
 * popup OAuth terisolasi.
 */
export class ViewManager {
  private readonly views = new Map<string, LiveView>()
  private readonly popups = new Set<BrowserWindow>()
  private activeId: string | null = null
  private bounds: ViewBounds | null = null
  private overlayActive = false
  private readonly deps: ViewManagerDeps

  constructor(deps: ViewManagerDeps) {
    this.deps = deps
  }

  // -------------------------------------------------------------------------
  // Query
  // -------------------------------------------------------------------------

  getActiveId(): string | null {
    return this.activeId
  }

  hasView(profileId: string): boolean {
    return this.views.has(profileId)
  }

  getLiveCount(): number {
    return this.views.size
  }

  /** ID profil hidup yang tidak sedang tampil. */
  getInactiveLiveIds(): string[] {
    return [...this.views.values()]
      .filter((lv) => lv.profileId !== this.activeId)
      .map((lv) => lv.profileId)
  }

  /** Semua ID profil yang view-nya hidup di memori. */
  getLiveIds(): string[] {
    return [...this.views.keys()]
  }

  /** Peta ID → waktu terakhir diaktifkan (ms). */
  getLastActiveAt(): Record<string, number> {
    const map: Record<string, number> = {}
    for (const lv of this.views.values()) map[lv.profileId] = lv.lastActiveAt
    return map
  }

  getBounds(): ViewBounds | null {
    return this.bounds
  }

  /** Tangkapan layar view aktif (untuk diagnosa / overlay). */
  async captureActive(): Promise<string | null> {
    const lv = this.activeId ? this.views.get(this.activeId) : undefined
    if (!lv) return null
    const wc = lv.view.webContents
    if (wc.isDestroyed()) return null
    try {
      const img = await wc.capturePage()
      if (img.isEmpty()) return null
      return img.resize({ width: 960 }).toDataURL()
    } catch {
      return null
    }
  }

  getRuntimeStatus(profileId: string): ProfileRuntimeStatus {
    const lv = this.views.get(profileId)
    if (!lv) {
      return { state: 'sleeping', currentUrl: '', canGoBack: false, canGoForward: false, lastOpenedAt: null }
    }
    return this.statusOf(lv)
  }

  getAllRuntime(): RuntimeMap {
    const map: RuntimeMap = {}
    for (const lv of this.views.values()) map[lv.profileId] = this.statusOf(lv)
    return map
  }

  private statusOf(lv: LiveView): ProfileRuntimeStatus {
    let state: ProfileRuntimeStatus['state']
    if (lv.crashed) state = 'crashed'
    else if (lv.loading) state = 'loading'
    else if (lv.profileId === this.activeId) state = 'active'
    else state = 'sleeping' // hidup di memori tetapi tidak tampil
    return {
      state,
      currentUrl: lv.currentUrl,
      canGoBack: lv.canGoBack,
      canGoForward: lv.canGoForward,
      lastOpenedAt: lv.lastOpenedAt
    }
  }

  private emit(lv: LiveView): void {
    this.deps.onRuntimeUpdate(lv.profileId, this.statusOf(lv))
  }

  // -------------------------------------------------------------------------
  // Aktivasi & pembuatan view
  // -------------------------------------------------------------------------

  /**
   * Tampilkan profil. Jika view belum ada, buat baru dan muat `lastUrl`.
   * Mengembalikan `created: true` bila view baru dibuat (untuk LRU cap).
   */
  activate(profile: Profile): { created: boolean } {
    const win = this.deps.getWindow()
    if (!win || win.isDestroyed()) return { created: false }

    let lv = this.views.get(profile.id)
    const created = !lv
    const previousActive = this.activeId

    if (!lv) {
      lv = this.createLiveView(profile)
      this.views.set(profile.id, lv)
    }

    const now = Date.now()
    lv.lastActiveAt = now
    lv.lastOpenedAt = now
    this.activeId = profile.id

    // Lepas view lama, pasang view baru.
    if (previousActive && previousActive !== profile.id) {
      const prev = this.views.get(previousActive)
      if (prev) {
        this.detachFromWindow(win, prev.view)
        this.emit(prev)
      }
    }
    if (!win.contentView.children.includes(lv.view)) {
      win.contentView.addChildView(lv.view)
    }
    this.applyBounds(lv.view)
    lv.view.setVisible(!this.overlayActive)

    this.deps.onProfilePersist(profile.id, { lastOpenedAt: now })
    this.emit(lv)
    return { created }
  }

  private createLiveView(profile: Profile): LiveView {
    const ses = this.deps.sessions.getSession(profile.id)
    const view = new WebContentsView({
      webPreferences: {
        session: ses,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        spellcheck: false
      }
    })
    view.setBackgroundColor('#FFFFFF')

    const lv: LiveView = {
      view,
      profileId: profile.id,
      lastActiveAt: Date.now(),
      crashed: false,
      loading: true,
      currentUrl: profile.lastUrl,
      canGoBack: false,
      canGoForward: false,
      lastOpenedAt: Date.now(),
      urlSaveTimer: null
    }

    const wc = view.webContents
    this.wireWebContents(lv, wc, ses)

    void wc.loadURL(profile.lastUrl).catch(() => undefined)
    wc.setZoomFactor(clampZoom(profile.zoomFactor))
    return lv
  }

  private wireWebContents(lv: LiveView, wc: WebContents, ses: Session): void {
    wc.setWindowOpenHandler(({ url }) => {
      if (isAuthOrMuseUrl(url)) {
        this.openOAuthPopup(url, ses)
      } else {
        void shell.openExternal(url).catch(() => undefined)
      }
      return { action: 'deny' }
    })

    wc.on('did-start-loading', () => {
      lv.loading = true
      lv.crashed = false
      this.emit(lv)
    })

    wc.on('did-stop-loading', () => {
      lv.loading = false
      this.refreshNavState(lv)
      this.emit(lv)
    })

    const onNavigate = (_e: unknown, url: string): void => {
      lv.currentUrl = url
      lv.crashed = false
      this.refreshNavState(lv)
      this.scheduleUrlSave(lv)
      this.emit(lv)
    }
    wc.on('did-navigate', onNavigate)
    wc.on('did-navigate-in-page', onNavigate)

    wc.on('page-title-updated', () => this.emit(lv))

    wc.on('render-process-gone', (_e, details) => {
      if (details.reason === 'clean-exit') return
      lv.crashed = true
      lv.loading = false
      this.emit(lv)
    })

    wc.on('destroyed', () => {
      if (lv.urlSaveTimer) clearTimeout(lv.urlSaveTimer)
    })
  }

  private refreshNavState(lv: LiveView): void {
    const wc = lv.view.webContents
    if (wc.isDestroyed()) return
    lv.canGoBack = wc.navigationHistory.canGoBack()
    lv.canGoForward = wc.navigationHistory.canGoForward()
  }

  private scheduleUrlSave(lv: LiveView): void {
    if (lv.urlSaveTimer) clearTimeout(lv.urlSaveTimer)
    lv.urlSaveTimer = setTimeout(() => {
      lv.urlSaveTimer = null
      if (lv.currentUrl && /^https?:\/\//.test(lv.currentUrl)) {
        this.deps.onProfilePersist(lv.profileId, { lastUrl: lv.currentUrl })
      }
    }, 400)
  }

  private detachFromWindow(win: BrowserWindow, view: WebContentsView): void {
    if (win.contentView.children.includes(view)) {
      win.contentView.removeChildView(view)
    }
  }

  private applyBounds(view: WebContentsView): void {
    if (!this.bounds) return
    view.setBounds({
      x: Math.round(this.bounds.x),
      y: Math.round(this.bounds.y),
      width: Math.max(0, Math.round(this.bounds.width)),
      height: Math.max(0, Math.round(this.bounds.height))
    })
  }

  // -------------------------------------------------------------------------
  // Bounds & overlay bridge
  // -------------------------------------------------------------------------

  setBounds(bounds: ViewBounds | null): void {
    this.bounds = bounds
      ? {
          x: Math.round(bounds.x),
          y: Math.round(bounds.y),
          width: Math.round(bounds.width),
          height: Math.round(bounds.height)
        }
      : null
    const lv = this.activeId ? this.views.get(this.activeId) : undefined
    if (lv) this.applyBounds(lv.view)
  }

  async setOverlayMode(active: boolean): Promise<OverlayResult> {
    const win = this.deps.getWindow()
    const lv = this.activeId ? this.views.get(this.activeId) : undefined

    if (active) {
      let snapshotDataUrl: string | undefined
      if (lv && win && !win.isDestroyed() && this.bounds && this.bounds.width > 0 && this.bounds.height > 0) {
        try {
          const wc = lv.view.webContents
          if (!wc.isDestroyed()) {
            const image = await wc.capturePage()
            if (!image.isEmpty()) snapshotDataUrl = image.resize({ width: 960 }).toDataURL()
          }
        } catch {
          snapshotDataUrl = undefined
        }
      }
      this.overlayActive = true
      if (lv && !lv.view.webContents.isDestroyed()) lv.view.setVisible(false)
      return snapshotDataUrl ? { snapshotDataUrl } : {}
    }

    this.overlayActive = false
    if (lv && win && !win.isDestroyed() && !lv.view.webContents.isDestroyed()) {
      this.applyBounds(lv.view)
      lv.view.setVisible(true)
    }
    return {}
  }

  // -------------------------------------------------------------------------
  // Navigasi & zoom
  // -------------------------------------------------------------------------

  navigate(action: NavigateAction): void {
    const lv = this.activeId ? this.views.get(this.activeId) : undefined
    if (!lv) return
    const wc = lv.view.webContents
    if (wc.isDestroyed()) return

    switch (action) {
      case 'back':
        if (wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack()
        break
      case 'forward':
        if (wc.navigationHistory.canGoForward()) wc.navigationHistory.goForward()
        break
      case 'reload':
        if (lv.crashed) {
          lv.crashed = false
          lv.loading = true
          this.emit(lv)
          void wc.loadURL(lv.currentUrl || this.deps.getBaseUrl()).catch(() => undefined)
        } else {
          wc.reload()
        }
        break
      case 'hard-reload':
        wc.reloadIgnoringCache()
        break
      case 'home':
        void wc.loadURL(this.deps.getBaseUrl()).catch(() => undefined)
        break
    }
  }

  setZoom(zoomFactor: number): void {
    const lv = this.activeId ? this.views.get(this.activeId) : undefined
    if (!lv) return
    const z = clampZoom(zoomFactor)
    const wc = lv.view.webContents
    if (wc.isDestroyed()) return
    wc.setZoomFactor(z)
    this.deps.onProfilePersist(lv.profileId, { zoomFactor: z })
    this.emit(lv)
  }

  // -------------------------------------------------------------------------
  // Hibernasi / penghapusan
  // -------------------------------------------------------------------------

  /** Hancurkan WebContentsView (membebaskan RAM) dan simpan URL terakhir. */
  hibernate(profileId: string): boolean {
    const lv = this.views.get(profileId)
    if (!lv) return false
    const win = this.deps.getWindow()
    const wasActive = this.activeId === profileId

    if (lv.urlSaveTimer) {
      clearTimeout(lv.urlSaveTimer)
      lv.urlSaveTimer = null
    }
    if (lv.currentUrl && /^https?:\/\//.test(lv.currentUrl)) {
      this.deps.onProfilePersist(profileId, { lastUrl: lv.currentUrl })
    }

    this.views.delete(profileId)
    if (win && !win.isDestroyed()) this.detachFromWindow(win, lv.view)
    if (!lv.view.webContents.isDestroyed()) lv.view.webContents.close()
    if (wasActive) this.activeId = null

    this.deps.onRuntimeUpdate(profileId, {
      state: 'sleeping',
      currentUrl: lv.currentUrl,
      canGoBack: false,
      canGoForward: false,
      lastOpenedAt: lv.lastOpenedAt
    })
    return true
  }

  /** Hancurkan view tanpa memancarkan event (dipakai saat profil dihapus). */
  destroyView(profileId: string): void {
    const lv = this.views.get(profileId)
    if (!lv) return
    const win = this.deps.getWindow()
    if (lv.urlSaveTimer) clearTimeout(lv.urlSaveTimer)
    this.views.delete(profileId)
    if (win && !win.isDestroyed()) this.detachFromWindow(win, lv.view)
    if (!lv.view.webContents.isDestroyed()) lv.view.webContents.close()
    if (this.activeId === profileId) this.activeId = null
  }

  /** Hapus semua view (saat aplikasi ditutup). */
  destroyAll(): void {
    for (const id of [...this.views.keys()]) this.destroyView(id)
    for (const p of [...this.popups]) {
      if (!p.isDestroyed()) p.destroy()
    }
    this.popups.clear()
  }

  // -------------------------------------------------------------------------
  // OAuth popup
  // -------------------------------------------------------------------------

  private openOAuthPopup(url: string, ses: Session): void {
    const parent = this.deps.getWindow()
    const popup = new BrowserWindow({
      width: OAUTH_POPUP_WIDTH,
      height: OAUTH_POPUP_HEIGHT,
      parent: parent ?? undefined,
      modal: false,
      show: false,
      title: 'Login',
      autoHideMenuBar: true,
      backgroundColor: '#FFFFFF',
      webPreferences: {
        session: ses,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        spellcheck: false
      }
    })
    popup.setMenuBarVisibility(false)
    this.popups.add(popup)

    // Popup OAuth boleh membuka popup lain (mis. pemilih akun Google) di jendela yang sama.
    popup.webContents.setWindowOpenHandler(({ url: nextUrl }) => {
      if (isAuthOrMuseUrl(nextUrl)) {
        void popup.loadURL(nextUrl).catch(() => undefined)
      } else {
        void shell.openExternal(nextUrl).catch(() => undefined)
      }
      return { action: 'deny' }
    })

    popup.once('ready-to-show', () => popup.show())
    popup.on('closed', () => {
      this.popups.delete(popup)
    })
    void popup.loadURL(url).catch(() => undefined)
  }
}
