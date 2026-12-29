import { BrowserWindow, WebContentsView, type Session, type WebContents } from 'electron'
import { clampZoom } from '../shared/constants'
import { isAuthOrMuseUrl } from '../shared/url-policy'
import type {
  ExitRiskItem,
  NavigateAction,
  OpenProfileResult,
  ProfileProtectionState,
  ProfileRecord,
  ProfileRuntimeStatus,
  RuntimeMap,
  UiCommand,
  VideoJob,
  ViewBounds
} from '../shared/types'
import { evaluateExitRisks, evaluateHibernationDecision } from './core/hibernation-policy'
import { canOpenAdditionalPage } from './core/resource-monitor'
import { PopupManager } from './popup-manager'
import type { SessionManager } from './session-manager'

export { isAuthOrMuseUrl }

/**
 * Deteksi murni apakah URL adalah halaman login resmi `muse.ai`.
 * Mengembalikan `false` untuk error jaringan / `chrome-error://` / domain lain (AK-04).
 */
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
  getActiveJobsForProfile: (profileId: string) => VideoJob[]
  isK4Verified: () => boolean
  getResourceSnapshot: () => { pressure: 'normal' | 'pressured' | 'critical'; systemFreeRamGiB: number; estimatedPageCostMB: number | null }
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
  checking: boolean
  keepAwake: boolean
  hasDirtyPrompt: boolean
  hasActiveUpload: boolean
  hasActiveDownload: boolean
  hasOpenPreview: boolean
  hasPendingApproval: boolean
  hasUncertainSend: boolean
  hasPageDependentJob: boolean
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
    hasDirtyPrompt: false,
    hasActiveLogin: false,
    hasActiveUpload: false,
    hasActiveDownload: false,
    hasOpenPreview: false,
    hasPendingApproval: false,
    hasUncertainSend: false,
    hasPageDependentJob: false
  }
}

/**
 * Pool `WebContentsView` dengan aturan PRD:
 * - Satu halaman terlihat pada satu waktu (HB-03).
 * - Evaluasi hibernasi 4 tingkat tanpa jeda buatan (HB-01).
 * - Tidak pernah melepas halaman terlindungi untuk memberi ruang halaman baru (HB-03).
 * - Buka profil tidur selalu ke beranda resmi kecuali `targetUrl` eksplisit (HB-02).
 * - Tidak memakai blur berat / capturePage overlay (UX-01).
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

  hasView(profileId: string): boolean {
    return this.views.has(profileId)
  }

  getLiveCounts(): { live: number; protected: number } {
    let protectedCount = 0
    for (const lv of this.views.values()) {
      const dec = evaluateHibernationDecision({
        isVisible: false,
        protection: this.buildProtection(lv),
        activeJobs: this.deps.getActiveJobsForProfile(lv.profileId),
        k4Verified: this.deps.isK4Verified()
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
      hasDirtyPrompt: lv.hasDirtyPrompt,
      hasActiveLogin,
      hasActiveUpload: lv.hasActiveUpload,
      hasActiveDownload: lv.hasActiveDownload,
      hasOpenPreview: lv.hasOpenPreview,
      hasPendingApproval: lv.hasPendingApproval,
      hasUncertainSend: lv.hasUncertainSend,
      hasPageDependentJob: lv.hasPageDependentJob
    }
    const dec = evaluateHibernationDecision({
      isVisible: false,
      protection: p,
      activeJobs: this.deps.getActiveJobsForProfile(lv.profileId),
      k4Verified: this.deps.isK4Verified()
    })
    p.reasons = dec.reasons
    return p
  }

  private statusOf(lv: LiveView): ProfileRuntimeStatus {
    let pageState: ProfileRuntimeStatus['pageState']
    if (lv.crashed) pageState = 'crashed'
    else if (lv.loading) pageState = 'loading'
    else pageState = 'active'
    return {
      pageState,
      checking: lv.checking,
      keepAwake: lv.keepAwake,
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
        checking: false,
        keepAwake: false,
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

  /**
   * HB-01 / HB-02 / HB-03: Buka halaman profil.
   * - Jika profil sudah hidup (terlindungi), langsung fokuskan tanpa memuat ulang.
   * - Jika profil tidur, buka beranda resmi (kecuali `targetUrl` eksplisit untuk Buka pekerjaan).
   * - Sebelum menambah halaman baru di atas halaman terlindungi, cek kapasitas RAM (PF-01).
   */
  openProfile(profile: ProfileRecord, opts?: { targetUrl?: string }): OpenProfileResult {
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
            reason: res.reason ?? 'Kapasitas RAM tidak mencukupi untuk membuka halaman tambahan.'
          }
        }
      }
      const startUrl = opts?.targetUrl || this.deps.getBaseUrl()
      lv = this.createLiveView(profile, startUrl)
      this.views.set(profile.id, lv)
    } else if (opts?.targetUrl && lv.currentUrl !== opts.targetUrl && !lv.view.webContents.isDestroyed()) {
      void lv.view.webContents.loadURL(opts.targetUrl).catch(() => undefined)
    }

    this.activeId = profile.id

    // Lepas view lama dan evaluasi hibernasi segera (HB-01)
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

  /** Kembali ke Dashboard / layar lokal: sembunyikan view aktif dan segera evaluasi hibernasi aman. */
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

  /** Lepas semua halaman aman yang sedang tidak terlihat (mis. saat minimize atau tekanan memori kritis). */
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
    const protection = this.buildProtection(lv)
    const activeJobs = this.deps.getActiveJobsForProfile(profileId)
    const dec = evaluateHibernationDecision({
      isVisible,
      protection,
      activeJobs,
      k4Verified: this.deps.isK4Verified()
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

  /** RC-01: Daftar risiko nyata di seluruh halaman hidup (Keep Awake saja tidak termasuk!). */
  getAllExitRisks(): ExitRiskItem[] {
    const items: ExitRiskItem[] = []
    const checkedProfiles = new Set<string>()

    for (const lv of this.views.values()) {
      checkedProfiles.add(lv.profileId)
      const risks = evaluateExitRisks(this.buildProtection(lv), this.deps.getActiveJobsForProfile(lv.profileId))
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

  setDirtyPrompt(profileId: string, dirty: boolean): void {
    const lv = this.views.get(profileId)
    if (!lv) return
    lv.hasDirtyPrompt = dirty
    this.emit(lv)
  }

  setDownloadActive(profileId: string, active: boolean): void {
    const lv = this.views.get(profileId)
    if (!lv) return
    lv.hasActiveDownload = active
    this.emit(lv)
    if (!active && profileId !== this.activeId) this.hibernateIfSafe(profileId)
  }

  notifyJobsChanged(profileId: string): void {
    const lv = this.views.get(profileId)
    if (!lv) return
    this.emit(lv)
    if (profileId !== this.activeId) this.hibernateIfSafe(profileId)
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
        protection: this.buildProtection(lv),
        activeJobs: this.deps.getActiveJobsForProfile(lv.profileId),
        k4Verified: this.deps.isK4Verified()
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
    view.setBackgroundColor('#FFFFFF')
    // Pencegahan kebocoran IP lokal via WebRTC
    view.webContents.setWebRTCIPHandlingPolicy('disable_non_proxied_udp')

    const initialZoom = clampZoom(profile.zoomFactor)
    const lv: LiveView = {
      view,
      profileId: profile.id,
      crashed: false,
      loading: true,
      checking: false,
      keepAwake: false,
      hasDirtyPrompt: false,
      hasActiveUpload: false,
      hasActiveDownload: false,
      hasOpenPreview: false,
      hasPendingApproval: false,
      hasUncertainSend: false,
      hasPageDependentJob: false,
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

    // UX-02: Hanya tangkap pintasan navigasi aplikasi yang tidak mengganggu pengetikan di Muse
    wc.on('before-input-event', (event, input) => {
      if (input.type !== 'keyDown' || this.overlayHidden || !(input.control || input.meta) || input.alt) return
      const key = input.key.toLowerCase()
      if (!input.shift && key === 'n') {
        event.preventDefault()
        this.deps.onShortcut?.({ type: 'open-profile-modal', mode: 'create' })
      } else if (!input.shift && key === 'k') {
        event.preventDefault()
        this.deps.onShortcut?.({ type: 'shortcut-search' })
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
}
