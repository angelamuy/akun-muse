import { existsSync } from 'node:fs'
import { promises as fs } from 'node:fs'
import { BrowserWindow, WebContentsView, type Session, type WebContents } from 'electron'
import { clampZoom } from '../shared/constants'
import { isAuthOrMuseUrl } from '../shared/url-policy'
import type {
  ExitRiskItem,
  InjectToMuseResult,
  NavigateAction,
  OpenProfileResult,
  ProfileProtectionState,
  ProfileRecord,
  ProfileRuntimeStatus,
  RuntimeMap,
  UiCommand,
  ViewBounds
} from '../shared/types'
import { evaluateExitRisks, evaluateHibernationDecision } from './core/hibernation-policy'
import { canOpenAdditionalPage } from './core/resource-monitor'
import { PopupManager } from './popup-manager'
import type { SessionManager } from './session-manager'

export { isAuthOrMuseUrl }

export function isMuseLoginUrl(rawUrl: string): boolean {
  if (!rawUrl || rawUrl.startsWith('chrome-error://')) return false
  try {
    const u = new URL(rawUrl)
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false
    const host = u.hostname.toLowerCase()
    if (host !== 'muse.ai' && !host.endsWith('.muse.ai')) return false
    return /^\/(login|signin|sign-in|auth\/login)(\/|$)/i.test(u.pathname)
  } catch {
    return false
  }
}

function isMuseHostUrl(rawUrl: string): boolean {
  if (!rawUrl || rawUrl.startsWith('chrome-error://')) return false
  try {
    const u = new URL(rawUrl)
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false
    const host = u.hostname.toLowerCase()
    return host === 'muse.ai' || host.endsWith('.muse.ai')
  } catch {
    return false
  }
}

function isAuthFlowPath(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl)
    return /^\/(login|signin|sign-in|signup|sign-up|auth)(\/|$)/i.test(u.pathname)
  } catch {
    return false
  }
}

export interface ViewManagerDeps {
  getWindow: () => BrowserWindow | null
  sessions: SessionManager
  getBaseUrl: () => string
  getProfileAlias: (profileId: string) => string
  getResourceSnapshot: () => {
    pressure: 'normal' | 'pressured' | 'critical'
    systemFreeRamGiB: number
    estimatedPageCostMB: number | null
  }
  onRuntimeUpdate: (profileId: string, status: ProfileRuntimeStatus) => void
  onProfilePersist: (profileId: string, patch: { lastUrl?: string; zoomFactor?: number; lastUsedAtUtc?: number }) => void
  onAuthStateDetected?: (profileId: string, state: 'authenticated' | 'login_required') => void
  onShortcut?: (cmd: UiCommand) => void
}

interface LiveView {
  view: WebContentsView
  profileId: string
  crashed: boolean
  loading: boolean
  keepAwake: boolean
  isRendering: boolean
  activeProjectId: string | null
  hasActiveDownload: boolean
  currentUrl: string
  zoomFactor: number
  canGoBack: boolean
  canGoForward: boolean
  sawLoginFlow: boolean
  urlSaveTimer: NodeJS.Timeout | null
  authCheckTimer: NodeJS.Timeout | null
}

function emptyProtection(): ProfileProtectionState {
  return {
    reasons: [],
    keepAwake: false,
    isRendering: false,
    hasActiveLogin: false,
    hasActiveDownload: false
  }
}

/**
 * Pool `WebContentsView` untuk Akun Muse v3.0 Cinema Studio:
 * - Satu halaman Muse terlihat pada satu waktu.
 * - Akun dengan `isRendering`, `keepAwake`, login popup, atau unduhan aktif tetap hidup di latar
 *   sehingga Muse 1 bisa merender video sambil pengguna menyiapkan Shot 2 di Muse 2!
 * - Akun idle otomatis ditidurkan saat berpindah/diminimalkan atau saat menekan `Tidurkan Idle`.
 */
export class ViewManager {
  private readonly views = new Map<string, LiveView>()
  private readonly popups: PopupManager
  private activeId: string | null = null
  private bounds: ViewBounds | null = null
  private overlayHidden = false
  private readonly deps: ViewManagerDeps

  constructor(deps: ViewManagerDeps) {
    this.deps = deps
    this.popups = new PopupManager({
      getWindow: deps.getWindow,
      onPopupCountChange: (profileId, count) => {
        const lv = this.views.get(profileId)
        if (lv) {
          if (count === 0) {
            lv.sawLoginFlow = true
            this.scheduleAuthCheck(lv, 600)
          }
          this.emit(lv)
          if (profileId !== this.activeId) this.hibernateIfSafe(profileId)
        }
      }
    })
  }

  getActiveId(): string | null {
    return this.activeId
  }

  getActiveProject(profileId: string): string | null {
    return this.views.get(profileId)?.activeProjectId ?? null
  }

  hasView(profileId: string): boolean {
    return this.views.has(profileId)
  }

  getLiveCounts(): { live: number; protected: number } {
    let protectedCount = 0
    for (const lv of this.views.values()) {
      const dec = evaluateHibernationDecision({
        isVisible: false,
        protection: this.buildProtection(lv)
      })
      if (!dec.canRelease) protectedCount++
    }
    return { live: this.views.size, protected: protectedCount }
  }

  private buildProtection(lv: LiveView): ProfileProtectionState {
    const hasActiveLogin = this.popups.getPopupCount(lv.profileId) > 0
    const p: ProfileProtectionState = {
      reasons: [],
      keepAwake: lv.keepAwake,
      isRendering: lv.isRendering,
      hasActiveLogin,
      hasActiveDownload: lv.hasActiveDownload
    }
    p.reasons = evaluateHibernationDecision({ isVisible: false, protection: p }).reasons
    return p
  }

  private statusOf(lv: LiveView): ProfileRuntimeStatus {
    const pageState: ProfileRuntimeStatus['pageState'] = lv.crashed
      ? 'crashed'
      : lv.loading
        ? 'loading'
        : 'active'
    return {
      pageState,
      keepAwake: lv.keepAwake,
      isRendering: lv.isRendering,
      activeProjectId: lv.activeProjectId,
      currentUrl: lv.currentUrl,
      canGoBack: lv.canGoBack,
      canGoForward: lv.canGoForward,
      protection: this.buildProtection(lv)
    }
  }

  getRuntimeStatus(profileId: string): ProfileRuntimeStatus {
    const lv = this.views.get(profileId)
    if (!lv) {
      return {
        pageState: 'sleeping',
        keepAwake: false,
        isRendering: false,
        activeProjectId: null,
        currentUrl: '',
        canGoBack: false,
        canGoForward: false,
        protection: emptyProtection()
      }
    }
    return this.statusOf(lv)
  }

  getAllRuntime(): RuntimeMap {
    const map: RuntimeMap = {}
    for (const lv of this.views.values()) map[lv.profileId] = this.statusOf(lv)
    return map
  }

  private syncVisibility(lv: LiveView): void {
    if (!lv.view.webContents.isDestroyed()) {
      const shouldShow = lv.profileId === this.activeId && !this.overlayHidden && !lv.crashed
      lv.view.setVisible(shouldShow)
    }
  }

  private emit(lv: LiveView): void {
    this.deps.onRuntimeUpdate(lv.profileId, this.statusOf(lv))
  }

  openProfile(profile: ProfileRecord, opts?: { targetUrl?: string; activeProjectId?: string | null }): OpenProfileResult {
    const win = this.deps.getWindow()
    if (!win || win.isDestroyed()) return { opened: false, deferred: false, reason: 'Jendela utama tidak tersedia' }

    const previousActive = this.activeId
    let lv = this.views.get(profile.id)

    if (!lv) {
      if (this.views.size > 0) {
        const res = canOpenAdditionalPage(this.deps.getResourceSnapshot())
        if (!res.allowed) {
          return {
            opened: false,
            deferred: true,
            reason: res.reason ?? 'RAM terbatas untuk membuka halaman Muse tambahan.'
          }
        }
      }
      const startUrl = opts?.targetUrl || this.deps.getBaseUrl()
      lv = this.createLiveView(profile, startUrl)
      this.views.set(profile.id, lv)
    } else if (opts?.targetUrl && lv.currentUrl !== opts.targetUrl && !lv.view.webContents.isDestroyed()) {
      void lv.view.webContents.loadURL(opts.targetUrl).catch(() => undefined)
    }

    if (opts?.activeProjectId !== undefined) {
      lv.activeProjectId = opts.activeProjectId
    }

    this.activeId = profile.id

    if (previousActive && previousActive !== profile.id) {
      const prev = this.views.get(previousActive)
      if (prev) {
        this.detachFromWindow(win, prev.view)
        this.emit(prev)
        this.hibernateIfSafe(previousActive)
      }
    }

    if (!win.contentView.children.includes(lv.view)) {
      win.contentView.addChildView(lv.view)
    }
    this.applyBounds(lv.view)
    this.syncVisibility(lv)

    this.deps.onProfilePersist(profile.id, { lastUsedAtUtc: Date.now() })
    this.emit(lv)
    return { opened: true, deferred: false }
  }

  hideActiveView(): void {
    const win = this.deps.getWindow()
    const prevId = this.activeId
    this.activeId = null
    if (prevId) {
      const lv = this.views.get(prevId)
      if (lv) {
        if (win && !win.isDestroyed()) this.detachFromWindow(win, lv.view)
        this.emit(lv)
        this.hibernateIfSafe(prevId)
      }
    }
  }

  hibernateAllSafeHidden(includeActiveIfWindowHidden = false): number {
    let released = 0
    for (const id of [...this.views.keys()]) {
      if (!includeActiveIfWindowHidden && id === this.activeId) continue
      const res = this.hibernateIfSafe(id, includeActiveIfWindowHidden)
      if (res.released) released++
    }
    return released
  }

  hibernateIfSafe(profileId: string, forceHidden = false): { released: boolean; reasons: string[] } {
    const lv = this.views.get(profileId)
    if (!lv) return { released: false, reasons: [] }

    const isVisible = !forceHidden && this.activeId === profileId && !this.overlayHidden
    const dec = evaluateHibernationDecision({
      isVisible,
      protection: this.buildProtection(lv)
    })

    if (!dec.canRelease) {
      return { released: false, reasons: dec.reasons }
    }

    const win = this.deps.getWindow()
    if (lv.urlSaveTimer) {
      clearTimeout(lv.urlSaveTimer)
      lv.urlSaveTimer = null
    }
    if (lv.authCheckTimer) {
      clearTimeout(lv.authCheckTimer)
      lv.authCheckTimer = null
    }
    if (lv.currentUrl && /^https?:\/\//.test(lv.currentUrl)) {
      this.deps.onProfilePersist(profileId, { lastUrl: lv.currentUrl })
    }
    this.views.delete(profileId)
    if (win && !win.isDestroyed()) this.detachFromWindow(win, lv.view)
    if (!lv.view.webContents.isDestroyed()) lv.view.webContents.close()
    if (this.activeId === profileId) this.activeId = null

    this.deps.onRuntimeUpdate(profileId, this.getRuntimeStatus(profileId))
    return { released: true, reasons: [] }
  }

  getAllExitRisks(): ExitRiskItem[] {
    const items: ExitRiskItem[] = []
    for (const lv of this.views.values()) {
      const risks = evaluateExitRisks(this.buildProtection(lv))
      if (risks.length > 0) {
        items.push({
          profileId: lv.profileId,
          alias: this.deps.getProfileAlias(lv.profileId),
          reasons: risks
        })
      }
    }
    return items
  }

  setKeepAwake(profileId: string, enabled: boolean): void {
    const lv = this.views.get(profileId)
    if (!lv) return
    lv.keepAwake = enabled
    this.emit(lv)
    if (!enabled && profileId !== this.activeId) this.hibernateIfSafe(profileId)
  }

  setRendering(profileId: string, enabled: boolean, projectId?: string | null): void {
    const lv = this.views.get(profileId)
    if (!lv) return
    lv.isRendering = enabled
    if (projectId !== undefined) lv.activeProjectId = projectId
    this.emit(lv)
    if (!enabled && profileId !== this.activeId) this.hibernateIfSafe(profileId)
  }

  setActiveProject(profileId: string, projectId: string | null): void {
    const lv = this.views.get(profileId)
    if (!lv) return
    lv.activeProjectId = projectId
    this.emit(lv)
  }

  setDownloadActive(profileId: string, active: boolean): void {
    const lv = this.views.get(profileId)
    if (!lv) return
    lv.hasActiveDownload = active
    this.emit(lv)
    if (!active && profileId !== this.activeId) this.hibernateIfSafe(profileId)
  }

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

  setOverlayHidden(hidden: boolean): void {
    this.overlayHidden = hidden
    const lv = this.activeId ? this.views.get(this.activeId) : undefined
    if (lv) {
      if (!hidden) this.applyBounds(lv.view)
      this.syncVisibility(lv)
    }
  }

  navigate(action: NavigateAction, force = false): { ok: boolean; needsConfirm?: boolean; reasons?: string[] } {
    const lv = this.activeId ? this.views.get(this.activeId) : undefined
    if (!lv) return { ok: false }
    const wc = lv.view.webContents
    if (wc.isDestroyed()) return { ok: false }

    if ((action === 'reload' || action === 'hard-reload' || action === 'home') && !force && !lv.crashed) {
      const dec = evaluateHibernationDecision({
        isVisible: false,
        protection: this.buildProtection(lv)
      })
      const realReasons = dec.reasons.filter((r) => r !== 'Keep Awake aktif')
      if (realReasons.length > 0) {
        return { ok: false, needsConfirm: true, reasons: realReasons }
      }
    }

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
    return { ok: true }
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

  destroyView(profileId: string): void {
    this.popups.closeForProfile(profileId)
    const lv = this.views.get(profileId)
    if (!lv) return
    const win = this.deps.getWindow()
    if (lv.urlSaveTimer) clearTimeout(lv.urlSaveTimer)
    if (lv.authCheckTimer) clearTimeout(lv.authCheckTimer)
    this.views.delete(profileId)
    if (win && !win.isDestroyed()) this.detachFromWindow(win, lv.view)
    if (!lv.view.webContents.isDestroyed()) lv.view.webContents.close()
    if (this.activeId === profileId) this.activeId = null
  }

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

  private createLiveView(profile: ProfileRecord, startUrl: string): LiveView {
    const ses = this.deps.sessions.getSession(profile.id)
    const view = new WebContentsView({
      webPreferences: {
        session: ses,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        spellcheck: false,
        backgroundThrottling: true
      }
    })
    view.setBackgroundColor('#0B0D12')
    view.webContents.setWebRTCIPHandlingPolicy('disable_non_proxied_udp')

    const initialZoom = clampZoom(profile.zoomFactor)
    const lv: LiveView = {
      view,
      profileId: profile.id,
      crashed: false,
      loading: true,
      keepAwake: false,
      isRendering: false,
      activeProjectId: null,
      hasActiveDownload: false,
      currentUrl: startUrl,
      zoomFactor: initialZoom,
      canGoBack: false,
      canGoForward: false,
      sawLoginFlow: false,
      urlSaveTimer: null,
      authCheckTimer: null
    }

    this.wireWebContents(lv, view.webContents, ses)
    void view.webContents.loadURL(startUrl).catch(() => undefined)
    view.webContents.setZoomFactor(initialZoom)
    return lv
  }

  private wireWebContents(lv: LiveView, wc: WebContents, ses: Session): void {
    wc.setWindowOpenHandler(({ url }) => this.popups.createWindowOpenHandler(url))
    wc.on('did-create-window', (popup) => {
      this.popups.attach(lv.profileId, popup, ses)
    })

    // Pintasan aman yang tidak mengganggu pengetikan prompt di halaman Muse
    wc.on('before-input-event', (event, input) => {
      if (input.type !== 'keyDown' || this.overlayHidden || !(input.control || input.meta) || input.alt) return
      const key = input.key.toLowerCase()
      if (!input.shift && key === 'n') {
        event.preventDefault()
        this.deps.onShortcut?.({ type: 'open-profile-modal', mode: 'create' })
      } else if (!input.shift && key === '1') {
        event.preventDefault()
        this.deps.onShortcut?.({ type: 'navigate', screen: 'create' })
      } else if (!input.shift && key === '2') {
        event.preventDefault()
        this.deps.onShortcut?.({ type: 'navigate', screen: 'muse' })
      } else if (!input.shift && key === '3') {
        event.preventDefault()
        this.deps.onShortcut?.({ type: 'navigate', screen: 'manage' })
      } else if (!input.shift && key === 'pageup') {
        event.preventDefault()
        this.deps.onShortcut?.({ type: 'shortcut-cycle-profile', direction: -1 })
      } else if (!input.shift && key === 'pagedown') {
        event.preventDefault()
        this.deps.onShortcut?.({ type: 'shortcut-cycle-profile', direction: 1 })
      }
    })

    wc.on('dom-ready', () => {
      if (!wc.isDestroyed()) wc.setZoomFactor(lv.zoomFactor)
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
      this.scheduleAuthCheck(lv, 250)
      this.emit(lv)
    })

    const onNavigate = (_e: unknown, url: string): void => {
      if (!url.startsWith('chrome-error://')) {
        lv.currentUrl = url
        this.scheduleUrlSave(lv)
        this.scheduleAuthCheck(lv, 250)
      }
      if (lv.crashed) {
        lv.crashed = false
        this.syncVisibility(lv)
      }
      if (!wc.isDestroyed()) wc.setZoomFactor(lv.zoomFactor)
      this.refreshNavState(lv)
      this.emit(lv)
    }
    wc.on('did-navigate', onNavigate)
    wc.on('did-navigate-in-page', onNavigate)

    wc.on('render-process-gone', (_e, details) => {
      if (details.reason === 'clean-exit') return
      lv.crashed = true
      lv.loading = false
      this.syncVisibility(lv)
      this.emit(lv)
    })

    wc.on('destroyed', () => {
      if (lv.urlSaveTimer) clearTimeout(lv.urlSaveTimer)
      if (lv.authCheckTimer) clearTimeout(lv.authCheckTimer)
    })
  }

  private scheduleAuthCheck(lv: LiveView, delayMs: number): void {
    if (!this.deps.onAuthStateDetected) return
    if (lv.authCheckTimer) clearTimeout(lv.authCheckTimer)
    lv.authCheckTimer = setTimeout(() => {
      lv.authCheckTimer = null
      void this.evaluateAuthState(lv)
    }, delayMs)
  }

  private async evaluateAuthState(lv: LiveView): Promise<void> {
    if (!this.deps.onAuthStateDetected || !this.views.has(lv.profileId)) return
    const url = lv.currentUrl
    if (!isMuseHostUrl(url)) return

    if (isMuseLoginUrl(url)) {
      lv.sawLoginFlow = true
      this.deps.onAuthStateDetected(lv.profileId, 'login_required')
      return
    }

    const hasCookie = await this.deps.sessions.detectAuthenticatedFromCookies(lv.profileId)
    if (!this.views.has(lv.profileId)) return
    if (hasCookie || (lv.sawLoginFlow && !isAuthFlowPath(url))) {
      lv.sawLoginFlow = false
      this.deps.onAuthStateDetected(lv.profileId, 'authenticated')
    }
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

  /**
   * Menunggu halaman `muse.ai` selesai dimuat (maks `timeoutMs`) + jeda singkat SPA render
   * sebelum melakukan auto-inject `.zip` dan instruksi.
   */
  async waitUntilReadyForInject(profileId: string, timeoutMs = 4500): Promise<void> {
    const lv = this.views.get(profileId)
    if (!lv || lv.view.webContents.isDestroyed()) return
    const wc = lv.view.webContents
    if (lv.loading || wc.isLoading()) {
      await new Promise<void>((resolve) => {
        let done = false
        const finish = (): void => {
          if (done) return
          done = true
          clearTimeout(timer)
          wc.removeListener('did-stop-loading', finish)
          wc.removeListener('destroyed', finish)
          resolve()
        }
        const timer = setTimeout(finish, timeoutMs)
        wc.once('did-stop-loading', finish)
        wc.once('destroyed', finish)
      })
    }
    await new Promise((r) => setTimeout(r, 700))
  }

  /**
   * Menyuntikkan file `.zip` + teks instruksi ke composer halaman `muse.ai` yang sedang aktif,
   * lalu opsional menekan tombol Kirim secara otomatis setelah jeda singkat.
   * Melaporkan hasil jujur `{ fileAttached, promptInserted, sent, message }`.
   */
  async injectZipAndPromptToActiveMuse(input: {
    zipPath: string
    zipName: string
    promptText: string
    autoSend: boolean
  }): Promise<InjectToMuseResult> {
    const lv = this.activeId ? this.views.get(this.activeId) : undefined
    if (!lv || lv.view.webContents.isDestroyed()) {
      return {
        ok: false,
        fileAttached: false,
        promptInserted: false,
        sent: false,
        message: 'Buka halaman akun Muse terlebih dahulu.'
      }
    }

    const wc = lv.view.webContents
    const MAX_INJECT_BYTES = 80 * 1024 * 1024
    let fileAttached = false
    let oversized = false
    let promptInserted = false
    let sent = false

    // 1. Lampirkan file ZIP (jika <= 80 MB) via DataTransfer ke <input type="file"> atau dropzone
    if (existsSync(input.zipPath)) {
      const stat = await fs.stat(input.zipPath).catch(() => null)
      if (stat && stat.size > MAX_INJECT_BYTES) {
        oversized = true
      } else if (stat) {
        try {
          const zipBuf = await fs.readFile(input.zipPath)
          const b64 = zipBuf.toString('base64')
          const safeName = JSON.stringify(input.zipName)
          const safeB64 = JSON.stringify(b64)
          fileAttached = Boolean(
            await wc.executeJavaScript(
              `(() => {
                try {
                  const bin = atob(${safeB64});
                  const bytes = new Uint8Array(bin.length);
                  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
                  const file = new File([bytes], ${safeName}, { type: 'application/zip' });
                  const dt = new DataTransfer();
                  dt.items.add(file);

                  const inputs = Array.from(document.querySelectorAll('input[type="file"]'));
                  if (inputs.length > 0) {
                    const target = inputs[inputs.length - 1];
                    target.files = dt.files;
                    target.dispatchEvent(new Event('input', { bubbles: true }));
                    target.dispatchEvent(new Event('change', { bubbles: true }));
                    return true;
                  }

                  const dropTarget =
                    document.querySelector('[data-testid*="drop" i], [role="textbox"], [contenteditable="true"], textarea, form, main') ||
                    document.body;
                  if (dropTarget) {
                    for (const type of ['dragenter', 'dragover', 'drop']) {
                      dropTarget.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }));
                    }
                    return true;
                  }
                  return false;
                } catch {
                  return false;
                }
              })()`,
              true
            )
          )
        } catch {
          fileAttached = false
        }
      }
    }

    // 2. Fokus composer & masukkan instruksi prompt
    if (input.promptText.trim()) {
      try {
        const focusInfo = (await wc.executeJavaScript(
          `(() => {
            const ta = document.querySelector('textarea:not([disabled])');
            if (ta) {
              ta.focus();
              const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')?.set;
              if (setter) setter.call(ta, ${JSON.stringify(input.promptText)});
              else ta.value = ${JSON.stringify(input.promptText)};
              ta.dispatchEvent(new InputEvent('input', { bubbles: true, data: ${JSON.stringify(input.promptText)}, inputType: 'insertText' }));
              ta.dispatchEvent(new Event('change', { bubbles: true }));
              return { kind: 'textarea', ok: true };
            }
            const ce =
              document.querySelector('[contenteditable="true"][role="textbox"]') ||
              document.querySelector('[contenteditable="true"]');
            if (ce) {
              ce.focus();
              return { kind: 'contenteditable', ok: true };
            }
            return { kind: 'none', ok: false };
          })()`,
          true
        )) as { kind?: string; ok?: boolean }

        if (focusInfo?.kind === 'textarea' && focusInfo.ok) {
          promptInserted = true
        } else if (focusInfo?.kind === 'contenteditable' && focusInfo.ok) {
          await wc.insertText(input.promptText)
          promptInserted = true
        }
      } catch {
        promptInserted = false
      }
    }

    // 3. Opsional tekan Kirim otomatis jika dicentang
    if (input.autoSend && (fileAttached || promptInserted)) {
      await new Promise((r) => setTimeout(r, 2500))
      if (!wc.isDestroyed()) {
        try {
          sent = Boolean(
            await wc.executeJavaScript(
              `(() => {
                const selectors = [
                  'button[type="submit"]:not([disabled])',
                  'button[aria-label*="send" i]:not([disabled])',
                  'button[aria-label*="kirim" i]:not([disabled])',
                  'button[title*="send" i]:not([disabled])',
                  'button[title*="kirim" i]:not([disabled])'
                ];
                for (const sel of selectors) {
                  const btn = document.querySelector(sel);
                  if (btn) {
                    btn.click();
                    return true;
                  }
                }
                const target = document.activeElement || document.querySelector('textarea:not([disabled]), [contenteditable="true"]');
                if (target) {
                  target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true, shiftKey: false }));
                  return true;
                }
                return false;
              })()`,
              true
            )
          )
        } catch {
          sent = false
        }
      }
    }

    const parts: string[] = []
    if (fileAttached) parts.push('ZIP dilampirkan')
    else if (oversized) parts.push('ZIP > 80 MB (silakan seret manual kartu ZIP)')
    else parts.push('ZIP gagal dilampirkan otomatis (silakan seret kartu ZIP)')

    if (promptInserted) parts.push('instruksi dimasukkan')
    else if (input.promptText.trim()) parts.push('instruksi disalin ke clipboard (tekan Ctrl+V)')

    if (input.autoSend) {
      parts.push(sent ? 'tombol Kirim ditekan' : 'silakan tekan Kirim manual')
    }

    return {
      ok: fileAttached || promptInserted,
      fileAttached,
      promptInserted,
      sent,
      message: parts.join(' • ')
    }
  }
}
