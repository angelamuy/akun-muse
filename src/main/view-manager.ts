import { BrowserWindow, WebContentsView, type Session, type WebContents } from 'electron'
import { clampZoom } from '../shared/constants'
import { isAuthOrMuseUrl } from '../shared/url-policy'
import type {
  NavigateAction,
  OverlayResult,
  Profile,
  ProfileRuntimeStatus,
  RuntimeMap,
  UiCommand,
  ViewBounds
} from '../shared/types'
import { PopupManager } from './popup-manager'
import type { SessionManager } from './session-manager'

export { isAuthOrMuseUrl }

export interface ViewManagerDeps {
  getWindow: () => BrowserWindow | null
  sessions: SessionManager
  getBaseUrl: () => string
  /** Dipanggil setiap status runtime satu profil berubah. */
  onRuntimeUpdate: (profileId: string, status: ProfileRuntimeStatus) => void
  /** Dipanggil saat URL/zoom/lastOpenedAt profil perlu dipersist. */
  onProfilePersist: (profileId: string, patch: Partial<Pick<Profile, 'lastUrl' | 'zoomFactor' | 'lastOpenedAt'>>) => void
  /** Dipanggil saat pintasan keyboard ditekan di dalam WebContentsView. */
  onShortcut?: (cmd: UiCommand) => void
}

interface LiveView {
  view: WebContentsView
  profileId: string
  lastActiveAt: number
  crashed: boolean
  loading: boolean
  currentUrl: string
  zoomFactor: number
  canGoBack: boolean
  canGoForward: boolean
  lastOpenedAt: number | null
  /** Timer debounce penyimpanan URL. */
  urlSaveTimer: NodeJS.Timeout | null
}

/**
 * Mengelola pool `WebContentsView` (satu per profil aktif), sinkronisasi bounds,
 * overlay bridge (sembunyikan view saat modal terbuka + snapshot blur), dan
 * delegasi popup OAuth terisolasi ke `PopupManager`.
 */
export class ViewManager {
  private readonly views = new Map<string, LiveView>()
  private readonly popups: PopupManager
  private activeId: string | null = null
  private bounds: ViewBounds | null = null
  private overlayActive = false
  private readonly deps: ViewManagerDeps

  constructor(deps: ViewManagerDeps) {
    this.deps = deps
    this.popups = new PopupManager({ getWindow: deps.getWindow })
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
    else state = 'active'
    return {
      state,
      currentUrl: lv.currentUrl,
      canGoBack: lv.canGoBack,
      canGoForward: lv.canGoForward,
      lastOpenedAt: lv.lastOpenedAt
    }
  }

  private syncVisibility(lv: LiveView): void {
    if (!lv.view.webContents.isDestroyed()) {
      lv.view.setVisible(!this.overlayActive && !lv.crashed)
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
  activate(profile: Profile, opts?: { persistLastOpened?: boolean }): { created: boolean } {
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
        prev.lastActiveAt = now
        this.detachFromWindow(win, prev.view)
        this.emit(prev)
      }
    }
    if (!win.contentView.children.includes(lv.view)) {
      win.contentView.addChildView(lv.view)
    }
    this.applyBounds(lv.view)
    this.syncVisibility(lv)

    if (opts?.persistLastOpened !== false) {
      this.deps.onProfilePersist(profile.id, { lastOpenedAt: now })
    }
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

    const initialZoom = clampZoom(profile.zoomFactor)
    const lv: LiveView = {
      view,
      profileId: profile.id,
      lastActiveAt: Date.now(),
      crashed: false,
      loading: true,
      currentUrl: profile.lastUrl,
      zoomFactor: initialZoom,
      canGoBack: false,
      canGoForward: false,
      lastOpenedAt: Date.now(),
      urlSaveTimer: null
    }

    const wc = view.webContents
    this.wireWebContents(lv, wc, ses)

    void wc.loadURL(profile.lastUrl).catch(() => undefined)
    wc.setZoomFactor(initialZoom)
    return lv
  }

  private wireWebContents(lv: LiveView, wc: WebContents, ses: Session): void {
    wc.setWindowOpenHandler(({ url }) => this.popups.createWindowOpenHandler(url))

    wc.on('did-create-window', (popup) => {
      this.popups.attach(lv.profileId, popup, ses)
    })

    wc.on('before-input-event', (event, input) => {
      if (input.type !== 'keyDown' || this.overlayActive || !(input.control || input.meta) || input.alt) {
        return
      }
      const key = input.key.toLowerCase()
      if (!input.shift && key >= '1' && key <= '9') {
        event.preventDefault()
        this.deps.onShortcut?.({ type: 'shortcut-switch-index', index: Number(key) - 1 })
        return
      }
      if (!input.shift && key === 'n') {
        event.preventDefault()
        this.deps.onShortcut?.({ type: 'open-profile-modal', mode: 'create', folderId: null })
        return
      }
      if (!input.shift && key === 'b') {
        event.preventDefault()
        this.deps.onShortcut?.({ type: 'shortcut-toggle-sidebar' })
        return
      }
      if (key === 'r') {
        event.preventDefault()
        this.navigate(input.shift ? 'hard-reload' : 'reload')
        return
      }
      if (input.shift && key === 'h') {
        event.preventDefault()
        this.deps.onShortcut?.({ type: 'shortcut-hibernate-all-inactive' })
      }
    })

    wc.on('dom-ready', () => {
      if (!wc.isDestroyed()) {
        wc.setZoomFactor(lv.zoomFactor)
      }
    })

    wc.on('did-start-loading', () => {
      lv.loading = true
      if (lv.crashed) {
        lv.crashed = false
        this.syncVisibility(lv)
      }
      this.emit(lv)
    })

    wc.on('did-stop-loading', () => {
      lv.loading = false
      this.refreshNavState(lv)
      this.emit(lv)
    })

    const onNavigate = (_e: unknown, url: string): void => {
      if (!url.startsWith('chrome-error://')) {
        lv.currentUrl = url
        this.scheduleUrlSave(lv)
      }
      if (lv.crashed) {
        lv.crashed = false
        this.syncVisibility(lv)
      }
      if (!wc.isDestroyed()) {
        wc.setZoomFactor(lv.zoomFactor)
      }
      this.refreshNavState(lv)
      this.emit(lv)
    }
    wc.on('did-navigate', onNavigate)
    wc.on('did-navigate-in-page', onNavigate)

    wc.on('page-title-updated', () => this.emit(lv))

    wc.on('render-process-gone', (_e, details) => {
      if (details.reason === 'clean-exit') return
      lv.crashed = true
      lv.loading = false
      this.syncVisibility(lv)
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
      this.syncVisibility(lv)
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
          this.syncVisibility(lv)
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
    lv.zoomFactor = z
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
    this.popups.closeForProfile(profileId)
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
  destroyAll(flushUrls = false): void {
    if (flushUrls) {
      for (const lv of this.views.values()) {
        if (lv.urlSaveTimer) {
          clearTimeout(lv.urlSaveTimer)
          lv.urlSaveTimer = null
          if (lv.currentUrl && /^https?:\/\//.test(lv.currentUrl)) {
            this.deps.onProfilePersist(lv.profileId, { lastUrl: lv.currentUrl })
          }
        }
      }
    }
    for (const id of [...this.views.keys()]) this.destroyView(id)
    this.popups.destroyAll()
  }
}
