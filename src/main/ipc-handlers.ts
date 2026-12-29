import { BrowserWindow, dialog, ipcMain, shell, type IpcMainInvokeEvent } from 'electron'
import { APP_VERSION, DISK_RECOVER_BYTES, DISK_WARN_BYTES } from '../shared/constants'
import { buildCapabilityMatrix } from '../shared/capabilities'
import { buildContextContinuationPreview } from '../shared/context-continuation'
import { computeStatisticsTable } from '../shared/quota-engine'
import {
  boundsSchema,
  createProfileSchema,
  idSchema,
  navigateActionSchema,
  recordObservationSchema,
  saveDraftSchema,
  settingsPatchSchema,
  startJobSchema,
  statsQuerySchema,
  updateJobStatusSchema,
  updateProfilePatchSchema,
  zoomSchema
} from '../shared/schemas'
import {
  IPC,
  type AppSettings,
  type AuthState,
  type BackupRecord,
  type DownloadState,
  type ExitRiskItem,
  type MediaItem,
  type ProfileRuntimeStatus,
  type RecoveryInfo,
  type ResourceMetrics,
  type UiCommand,
  type WorkspaceSnapshot
} from '../shared/types'
import { showProfileContextMenu } from './context-menu'
import type { BackupManager } from './core/backup-manager'
import { evaluateExitRisks } from './core/hibernation-policy'
import type { SanitizedLogger } from './core/logger'
import type { MediaManager } from './core/media-manager'
import type { NotificationManager } from './core/notification-manager'
import type { ResourceMonitor } from './core/resource-monitor'
import type { AppDatabase } from './db/database'
import type { SessionManager } from './session-manager'
import type { ViewManager } from './view-manager'

export interface IpcContext {
  dataRoot: string
  db: AppDatabase
  sessions: SessionManager
  views: ViewManager
  resources: ResourceMonitor
  backups: BackupManager
  media: MediaManager
  notifications: NotificationManager
  logger: SanitizedLogger
  getWindow: () => BrowserWindow | null
  allowCloseOnce: () => void
  applyTheme: (theme: AppSettings['theme']) => void
}

function okSender(ctx: IpcContext, event: IpcMainInvokeEvent): boolean {
  const win = ctx.getWindow()
  return !!win && !win.isDestroyed() && event.sender === win.webContents
}

function broadcast(ctx: IpcContext, channel: string, payload?: unknown): void {
  const win = ctx.getWindow()
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload)
}

export function emitSnapshotChanged(ctx: IpcContext): void {
  broadcast(ctx, IPC.eventSnapshotChanged)
}

export function emitRuntime(ctx: IpcContext, profileId: string, status: ProfileRuntimeStatus): void {
  broadcast(ctx, IPC.eventRuntimeUpdate, { profileId, status })
}

export function emitMetrics(ctx: IpcContext, metrics: ResourceMetrics): void {
  broadcast(ctx, IPC.eventMetricsUpdate, metrics)
}

export function emitUiCommand(ctx: IpcContext, cmd: UiCommand): void {
  broadcast(ctx, IPC.eventUiCommand, cmd)
}

export function computeExitRisks(ctx: IpcContext): ExitRiskItem[] {
  if (ctx.db.isCorrupted()) return []
  const byProfile = new Map<string, ExitRiskItem>()
  for (const r of ctx.views.getAllExitRisks()) byProfile.set(r.profileId, { ...r, reasons: [...r.reasons] })

  for (const p of ctx.db.listProfiles()) {
    const jobs = ctx.db.listJobs().filter((j) => j.profileId === p.id)
    const rt = ctx.views.getRuntimeStatus(p.id)
    const risks = evaluateExitRisks(rt.protection, jobs)
    if (risks.length > 0) {
      const existing = byProfile.get(p.id)
      if (existing) {
        for (const r of risks) if (!existing.reasons.includes(r)) existing.reasons.push(r)
      } else {
        byProfile.set(p.id, { profileId: p.id, alias: p.alias, reasons: risks })
      }
    }
  }
  return [...byProfile.values()]
}

export function buildRecoveryInfo(ctx: IpcContext): RecoveryInfo {
  if (ctx.db.isCorrupted()) {
    return {
      dbCorrupted: true,
      corruptReason: ctx.db.getCorruptReason(),
      hadUncleanShutdown: false,
      uncertainJobsCount: 0,
      interruptedDownloadsCount: 0,
      loginRequiredCount: 0,
      lastVerifiedBackup: null
    }
  }
  const jobs = ctx.db.listJobs()
  const profiles = ctx.db.listProfiles()
  const backups = ctx.db.listBackups().filter((b) => b.verified)
  return {
    dbCorrupted: false,
    corruptReason: null,
    hadUncleanShutdown: ctx.db.getHadUncleanShutdown(),
    uncertainJobsCount: jobs.filter((j) => j.status === 'uncertain').length,
    interruptedDownloadsCount: jobs.filter((j) => j.downloadState === 'interrupted').length,
    loginRequiredCount: profiles.filter((p) => p.authState === 'login_required').length,
    lastVerifiedBackup: backups[0] ?? null
  }
}

export function buildSnapshot(ctx: IpcContext): WorkspaceSnapshot {
  const metrics = ctx.resources.getMetrics()
  return {
    appVersion: APP_VERSION,
    isPreviewRelease: true,
    settings: ctx.db.getSettings(),
    profiles: ctx.db.listProfiles(),
    observations: ctx.db.listObservations(),
    transitions: ctx.db.listTransitions(),
    jobs: ctx.db.listJobs(),
    drafts: ctx.db.listDrafts(),
    media: ctx.media.listWithDiskStatus(),
    activities: ctx.db.listActivities(),
    backups: ctx.db.listBackups(),
    runtime: ctx.views.getAllRuntime(),
    metrics,
    capabilities: buildCapabilityMatrix(),
    recovery: buildRecoveryInfo(ctx),
    storage: {
      dataRoot: ctx.dataRoot,
      dbPath: ctx.db.dbPath,
      mediaDir: ctx.media.getMediaRoot(),
      backupsDir: ctx.backups.backupsDir,
      logsDir: ctx.logger.logsDir,
      diskFreeBytes: metrics.diskFreeBytes,
      diskWarnBytes: DISK_WARN_BYTES,
      diskRecoverBytes: DISK_RECOVER_BYTES
    }
  }
}

export function registerIpcHandlers(ctx: IpcContext): void {
  const handle = <T>(channel: string, fn: (event: IpcMainInvokeEvent, ...args: unknown[]) => Promise<T> | T): void => {
    ipcMain.removeHandler(channel)
    ipcMain.handle(channel, async (event, ...args) => {
      if (!okSender(ctx, event)) throw new Error('Pengirim IPC tidak dikenal')
      return fn(event, ...args)
    })
  }

  // -------------------------------------------------------------------------
  // Workspace
  // -------------------------------------------------------------------------

  handle<WorkspaceSnapshot>(IPC.workspaceGetSnapshot, () => buildSnapshot(ctx))

  handle<AppSettings>(IPC.workspaceUpdateSettings, (_e, patch) => {
    const parsed = settingsPatchSchema.parse(patch ?? {})
    const next = ctx.db.updateSettings(parsed)
    ctx.applyTheme(next.theme)
    emitSnapshotChanged(ctx)
    return next
  })

  handle(IPC.workspaceGetStats, (_e, rawQuery) => {
    const query = statsQuerySchema.parse(rawQuery)
    return computeStatisticsTable(ctx.db.listProfiles(), ctx.db.listObservations(), ctx.db.listTransitions(), query)
  })

  handle<void>(IPC.workspaceOpenFolder, async (_e, rawKind, rawTargetPath) => {
    const kind = String(rawKind)
    if (kind === 'data') await shell.openPath(ctx.dataRoot)
    else if (kind === 'media') await shell.openPath(ctx.media.getMediaRoot())
    else if (kind === 'backups') await shell.openPath(ctx.backups.backupsDir)
    else if (kind === 'logs') await shell.openPath(ctx.logger.logsDir)
    else if (kind === 'file' && typeof rawTargetPath === 'string') {
      shell.showItemInFolder(ctx.media.resolveFullPath(rawTargetPath))
    }
  })

  handle(IPC.workspaceCheckUpdates, () => {
    return {
      available: false,
      currentVersion: APP_VERSION,
      message: 'Belum ada server pembaruan bertanda tangan yang dikonfigurasi. Tidak ada perubahan otomatis yang dilakukan.'
    }
  })

  handle<RecoveryInfo>(IPC.workspaceRefreshRecovery, () => buildRecoveryInfo(ctx))

  // -------------------------------------------------------------------------
  // Profiles (AK-01..06)
  // -------------------------------------------------------------------------

  handle(IPC.profilesCreate, (_e, rawInput) => {
    const input = createProfileSchema.parse(rawInput)
    const created = ctx.db.createProfileTransactional({
      alias: input.alias,
      avatarColor: input.avatarColor,
      icon: input.icon,
      lastUrl: ctx.db.getSettings().baseUrl,
      authState: 'login_required'
    })
    void ctx.logger.log('profile.created', { profileId: created.id })
    emitSnapshotChanged(ctx)
    return created
  })

  handle(IPC.profilesUpdate, (_e, rawId, rawPatch) => {
    const id = idSchema.parse(rawId)
    const patch = updateProfilePatchSchema.parse(rawPatch ?? {})
    const updated = ctx.db.updateProfile(id, patch)
    emitSnapshotChanged(ctx)
    return updated
  })

  handle<void>(IPC.profilesLogout, async (_e, rawId) => {
    const id = idSchema.parse(rawId)
    const profile = ctx.db.getProfile(id)
    if (!profile) throw new Error('Profil tidak ditemukan')
    ctx.views.destroyView(id)
    await ctx.sessions.clearStorage(id)
    ctx.db.setProfileAuthState(id, 'login_required', { bumpSessionEpoch: true })
    ctx.notifications.notify({
      profileId: id,
      eventType: 'login_required',
      dedupKey: `logout:${id}:${profile.sessionEpoch + 1}`,
      windowsTitle: 'Perlu login ulang',
      windowsBody: 'Satu profil telah keluar dari akun.',
      inAppDetail: `Profil “${profile.alias}” telah keluar dari akun. Alias, media, dan histori tetap tersimpan.`,
      actionLabel: 'Login ulang',
      actionTarget: { screen: 'muse', profileId: id }
    })
    emitSnapshotChanged(ctx)
  })

  handle<void>(IPC.profilesSetAuthState, (_e, rawId, rawState) => {
    const id = idSchema.parse(rawId)
    const state = rawState as AuthState
    if (state !== 'unknown' && state !== 'authenticated' && state !== 'login_required') {
      throw new Error('Status autentikasi tidak valid')
    }
    const prev = ctx.db.getProfile(id)
    if (!prev) throw new Error('Profil tidak ditemukan')
    const updated = ctx.db.setProfileAuthState(id, state)
    if (state === 'authenticated') {
      ctx.db.resolveActivitiesByType('login_required', id)
      if (ctx.db.listProfiles().every((p) => p.authState !== 'login_required')) {
        ctx.db.resolveActivitiesByType('login_required')
      }
    } else if (state === 'login_required') {
      ctx.notifications.notify({
        profileId: id,
        eventType: 'login_required',
        dedupKey: `auth_req:${id}:${updated.sessionEpoch}`,
        windowsTitle: 'Perlu login ulang',
        windowsBody: 'Sesi satu profil perlu diperbarui.',
        inAppDetail: `Profil “${updated.alias}” membutuhkan login ulang.`,
        actionLabel: 'Login ulang',
        actionTarget: { screen: 'muse', profileId: id }
      })
    }
    emitSnapshotChanged(ctx)
  })

  handle(IPC.profilesDelete, async (_e, rawId, rawOpts) => {
    const id = idSchema.parse(rawId)
    const opts = (rawOpts ?? { deleteMedia: false, deleteHistory: false }) as { deleteMedia: boolean; deleteHistory: boolean }
    const profile = ctx.db.getProfile(id)
    if (!profile) throw new Error('Profil tidak ditemukan')

    const rt = ctx.views.getRuntimeStatus(id)
    const activeJobs = ctx.db.listJobs().filter((j) => j.profileId === id && ['sending', 'processing', 'needs_action', 'uncertain'].includes(j.status))
    const drafts = ctx.db.listDrafts().filter((d) => d.profileId === id)
    const blockedReasons: string[] = []
    if (rt.protection.hasActiveUpload) blockedReasons.push('Unggah sedang berlangsung')
    if (rt.protection.hasActiveDownload) blockedReasons.push('Unduhan sedang berlangsung')
    if (activeJobs.length > 0) blockedReasons.push(`Ada ${activeJobs.length} pekerjaan aktif/belum pasti`)
    if (drafts.length > 0) blockedReasons.push(`Ada ${drafts.length} draf belum dihapus`)

    if (blockedReasons.length > 0) {
      return { ok: false, blockedReasons }
    }

    ctx.views.destroyView(id)
    await ctx.sessions.clearStorage(id)
    ctx.db.deleteProfileTransactional(id, opts)
    await ctx.sessions.purgePartitionOnDelete(id)
    void ctx.logger.log('profile.deleted', { profileId: id })
    emitSnapshotChanged(ctx)
    return { ok: true }
  })

  handle<void>(IPC.profilesClearCacheOnly, async (_e, rawId) => {
    const id = idSchema.parse(rawId)
    await ctx.sessions.clearCacheOnly(id)
  })

  handle<void>(IPC.profilesShowContextMenu, (_e, rawId) => {
    const id = idSchema.parse(rawId)
    const profile = ctx.db.getProfile(id)
    if (!profile) return
    showProfileContextMenu(
      {
        sessions: ctx.sessions,
        views: ctx.views,
        getWindow: ctx.getWindow,
        emitUiCommand: (cmd) => emitUiCommand(ctx, cmd),
        onOpenProfile: (profileId) => emitUiCommand(ctx, { type: 'navigate', screen: 'muse', profileId }),
        onLogoutProfile: async (profileId) => {
          const p = ctx.db.getProfile(profileId)
          if (!p) return
          ctx.views.destroyView(profileId)
          await ctx.sessions.clearStorage(profileId)
          ctx.db.setProfileAuthState(profileId, 'login_required', { bumpSessionEpoch: true })
          emitSnapshotChanged(ctx)
        }
      },
      profile
    )
  })

  // -------------------------------------------------------------------------
  // Quota Observations (KU-01..05)
  // -------------------------------------------------------------------------

  handle(IPC.quotaRecord, (_e, rawInput) => {
    const input = recordObservationSchema.parse(rawInput)
    const prevLatest = ctx.db.listObservations(input.profileId).find((o) => o.quotaType === input.quotaType)
    const obs = ctx.db.recordQuotaObservationTransactional(input)

    const profile = ctx.db.getProfile(input.profileId)
    if (profile && prevLatest?.status !== obs.status) {
      if (obs.status === 'limit') {
        ctx.notifications.notify({
          profileId: profile.id,
          eventType: obs.quotaType === 'video' ? 'limit_video' : 'limit_general',
          dedupKey: `limit:${profile.id}:${obs.quotaType}:${new Date(obs.observedAtUtc).toISOString().slice(0, 13)}`,
          windowsTitle: obs.quotaType === 'video' ? 'Batas video tercapai' : 'Batas umum tercapai',
          windowsBody: 'Satu profil mencapai batas kuota.',
          inAppDetail: `Profil “${profile.alias}” tercatat mencapai ${obs.quotaType === 'video' ? 'VIDEO LIMIT' : 'LIMIT umum'}.`,
          actionLabel: 'Lihat detail kuota',
          actionTarget: { screen: 'profile-detail', profileId: profile.id }
        })
      } else if (prevLatest?.status === 'limit' && obs.status === 'available' && !obs.conflict) {
        ctx.notifications.notify({
          profileId: profile.id,
          eventType: 'quota_recovered',
          dedupKey: `recover:${profile.id}:${obs.quotaType}:${obs.id}`,
          windowsTitle: 'Kuota kembali tersedia',
          windowsBody: 'Kuota satu profil terverifikasi pulih.',
          inAppDetail: `Kuota ${obs.quotaType === 'video' ? 'video' : 'umum'} profil “${profile.alias}” kembali tersedia.`,
          actionLabel: 'Buka profil',
          actionTarget: { screen: 'profile-detail', profileId: profile.id }
        })
      }
    }

    emitSnapshotChanged(ctx)
    return obs
  })

  handle(IPC.quotaGetProfile, (_e, rawId) => {
    const id = idSchema.parse(rawId)
    return {
      observations: ctx.db.listObservations(id),
      transitions: ctx.db.listTransitions(id)
    }
  })

  // -------------------------------------------------------------------------
  // Video Jobs (VD-02..06)
  // -------------------------------------------------------------------------

  handle(IPC.jobsStartManaged, (_e, rawInput) => {
    const input = startJobSchema.parse(rawInput)
    const res = ctx.db.startManagedJobTransactional(input)
    if (res.ok && res.job) {
      ctx.views.notifyJobsChanged(input.profileId)
      void ctx.logger.log('job.started', { profileId: input.profileId })
    }
    emitSnapshotChanged(ctx)
    return res
  })

  handle(IPC.jobsUpdateStatus, (_e, rawJobId, rawPatch) => {
    const jobId = idSchema.parse(rawJobId)
    const patch = updateJobStatusSchema.parse(rawPatch)
    const updated = ctx.db.updateJobStatus(jobId, patch)
    ctx.views.notifyJobsChanged(updated.profileId)

    const profile = ctx.db.getProfile(updated.profileId)
    if (updated.status === 'completed') {
      ctx.notifications.notify({
        profileId: updated.profileId,
        eventType: 'video_done',
        dedupKey: `job_done:${updated.id}`,
        windowsTitle: 'Pekerjaan video selesai',
        windowsBody: 'Satu pekerjaan video telah selesai.',
        inAppDetail: `Pekerjaan “${updated.title}” pada “${profile?.alias ?? 'profil'}” selesai di Muse.`,
        actionLabel: 'Lihat hasil',
        actionTarget: { screen: 'activity', tab: 'jobs', jobId: updated.id }
      })
    } else if (updated.status === 'rejected_or_failed') {
      ctx.notifications.notify({
        profileId: updated.profileId,
        eventType: 'video_failed',
        dedupKey: `job_fail:${updated.id}`,
        windowsTitle: 'Pekerjaan video gagal',
        windowsBody: 'Satu pekerjaan video tidak berhasil.',
        inAppDetail: `Pekerjaan “${updated.title}” gagal: ${updated.failureReason ?? 'lihat detail di Muse'}.`,
        actionLabel: 'Lihat penyebab',
        actionTarget: { screen: 'activity', tab: 'jobs', jobId: updated.id }
      })
    } else if (updated.status === 'needs_action') {
      ctx.notifications.notify({
        profileId: updated.profileId,
        eventType: 'needs_approval',
        dedupKey: `job_action:${updated.id}`,
        windowsTitle: 'Memerlukan tindakan',
        windowsBody: 'Agen Muse menunggu persetujuan Anda.',
        inAppDetail: `Pekerjaan “${updated.title}” pada “${profile?.alias ?? 'profil'}” menunggu tinjauan Anda.`,
        actionLabel: 'Tinjau permintaan',
        actionTarget: { screen: 'muse', profileId: updated.profileId }
      })
    }

    emitSnapshotChanged(ctx)
    return updated
  })

  handle(IPC.jobsCloseAmbiguous, (_e, rawJobId) => {
    const jobId = idSchema.parse(rawJobId)
    const updated = ctx.db.closeAmbiguousJobLocally(jobId)
    ctx.views.notifyJobsChanged(updated.profileId)
    void ctx.logger.log('job.closed_locally', { profileId: updated.profileId })
    emitSnapshotChanged(ctx)
    return updated
  })

  handle(IPC.jobsMarkDownload, (_e, rawJobId, rawState, rawMediaId) => {
    const jobId = idSchema.parse(rawJobId)
    const updated = ctx.db.markJobDownloadState(jobId, rawState as DownloadState, typeof rawMediaId === 'string' ? rawMediaId : null)
    emitSnapshotChanged(ctx)
    return updated
  })

  // -------------------------------------------------------------------------
  // Drafts & Context Continuation (CT-01, CT-02)
  // -------------------------------------------------------------------------

  handle(IPC.draftsSave, (_e, rawInput) => {
    const input = saveDraftSchema.parse(rawInput)
    const saved = ctx.db.saveDraft(input)
    emitSnapshotChanged(ctx)
    return saved
  })

  handle<void>(IPC.draftsDelete, (_e, rawId) => {
    ctx.db.deleteDraft(idSchema.parse(rawId))
    emitSnapshotChanged(ctx)
  })

  handle(IPC.draftsPreviewContext, (_e, rawInput) => {
    const inp = rawInput as {
      sourceProfileId: string
      targetProfileId: string
      sourceDraftId: string | null
      maxChars: number
      extraText: string
      requiredMediaIds: string[]
      optionalMediaIds: string[]
    }
    const drafts = ctx.db.listDrafts()
    const draft = inp.sourceDraftId ? (drafts.find((d) => d.id === inp.sourceDraftId) ?? null) : null
    const allMedia = ctx.media.listWithDiskStatus()
    const reqSet = new Set(inp.requiredMediaIds)
    const optSet = new Set(inp.optionalMediaIds)
    return buildContextContinuationPreview({
      sourceProfileId: inp.sourceProfileId,
      targetProfileId: inp.targetProfileId,
      draft,
      extraText: inp.extraText ?? '',
      requiredMedia: allMedia.filter((m) => reqSet.has(m.id)),
      optionalMedia: allMedia.filter((m) => optSet.has(m.id)),
      maxChars: inp.maxChars || 4000
    })
  })

  // -------------------------------------------------------------------------
  // Media (MD-01..03)
  // -------------------------------------------------------------------------

  handle(IPC.mediaImportFiles, async (_e, rawProfileId) => {
    const profileId = typeof rawProfileId === 'string' ? idSchema.parse(rawProfileId) : null
    const win = ctx.getWindow()
    const res = await dialog.showOpenDialog(win!, {
      title: 'Pilih media atau dokumen lokal',
      properties: ['openFile', 'multiSelections']
    })
    if (res.canceled || res.filePaths.length === 0) return { imported: [] as MediaItem[], skipped: [] }

    const imported: MediaItem[] = []
    const skipped: Array<{ name: string; reason: string }> = []
    for (const fp of res.filePaths) {
      try {
        const out = await ctx.media.importLocalFile(fp, profileId)
        imported.push(out.item)
      } catch (err) {
        skipped.push({ name: fp, reason: err instanceof Error ? err.message : String(err) })
      }
    }
    emitSnapshotChanged(ctx)
    return { imported, skipped }
  })

  handle(IPC.mediaRelink, async (_e, rawMediaId) => {
    const mediaId = idSchema.parse(rawMediaId)
    const win = ctx.getWindow()
    const res = await dialog.showOpenDialog(win!, {
      title: 'Temukan ulang berkas lokal',
      properties: ['openFile']
    })
    if (res.canceled || !res.filePaths[0]) return null
    const updated = await ctx.media.relinkMedia(mediaId, res.filePaths[0])
    emitSnapshotChanged(ctx)
    return updated
  })

  handle<void>(IPC.mediaDelete, async (_e, rawMediaId) => {
    await ctx.media.deleteMedia(idSchema.parse(rawMediaId))
    emitSnapshotChanged(ctx)
  })

  handle<string>(IPC.mediaCopyPath, (_e, rawMediaId) => {
    const item = ctx.media.listWithDiskStatus().find((m) => m.id === idSchema.parse(rawMediaId))
    if (!item) throw new Error('Berkas tidak ditemukan')
    return ctx.media.resolveFullPath(item.relativePath)
  })

  // -------------------------------------------------------------------------
  // Activities
  // -------------------------------------------------------------------------

  handle<void>(IPC.activitiesResolve, (_e, rawId) => {
    ctx.db.resolveActivity(idSchema.parse(rawId))
    emitSnapshotChanged(ctx)
  })

  handle<void>(IPC.activitiesClearClosed, () => {
    ctx.db.clearClosedActivities()
    emitSnapshotChanged(ctx)
  })

  // -------------------------------------------------------------------------
  // Backup & Restore (BK-01..03)
  // -------------------------------------------------------------------------

  handle<BackupRecord>(IPC.backupCreateManual, async (_e, rawOpts) => {
    const opts = (rawOpts ?? {}) as { includeMediaIds?: string[]; passphrase?: string; label?: string }
    const rec = await ctx.backups.createBackup({
      kind: 'manual',
      includeMediaIds: opts.includeMediaIds ?? [],
      passphrase: opts.passphrase || undefined,
      label: opts.label || 'manual'
    })
    emitSnapshotChanged(ctx)
    return rec
  })

  handle(IPC.backupRestore, async (_e, rawBackupId, rawOpts) => {
    const backupId = idSchema.parse(rawBackupId)
    const opts = (rawOpts ?? {}) as { passphrase?: string; profiles?: boolean; stats?: boolean; drafts?: boolean; settings?: boolean }
    const res = await ctx.backups.restoreFromBackup(backupId, opts)
    if (res.ok) emitSnapshotChanged(ctx)
    return res
  })

  handle(IPC.backupExportEncrypted, async (_e, rawOpts) => {
    const opts = rawOpts as { includeMediaIds: string[]; passphrase: string }
    const win = ctx.getWindow()
    const save = await dialog.showSaveDialog(win!, {
      title: 'Ekspor Cadangan Terenkripsi',
      defaultPath: `akun-muse-backup-${new Date().toISOString().slice(0, 10)}.ambak.enc`,
      filters: [{ name: 'Cadangan Akun Muse Terenkripsi', extensions: ['enc'] }]
    })
    if (save.canceled || !save.filePath) return { ok: false, message: 'Ekspor dibatalkan' }
    await ctx.backups.exportEncryptedToFile(save.filePath, opts.passphrase, opts.includeMediaIds ?? [])
    emitSnapshotChanged(ctx)
    return { ok: true, filePath: save.filePath, message: 'Cadangan terenkripsi berhasil disimpan.' }
  })

  // -------------------------------------------------------------------------
  // Diagnostics (PV-03)
  // -------------------------------------------------------------------------

  handle(IPC.diagnosticsPreview, () => ctx.logger.preview())

  handle(IPC.diagnosticsExport, async () => {
    const win = ctx.getWindow()
    const save = await dialog.showSaveDialog(win!, {
      title: 'Simpan Laporan Diagnostik Tersaring',
      defaultPath: `akun-muse-diag-${new Date().toISOString().slice(0, 10)}.jsonl`,
      filters: [{ name: 'Log JSONL', extensions: ['jsonl', 'txt'] }]
    })
    if (save.canceled || !save.filePath) return { ok: false }
    await ctx.logger.exportToFile(save.filePath)
    return { ok: true, filePath: save.filePath }
  })

  // -------------------------------------------------------------------------
  // View (HB-01..03)
  // -------------------------------------------------------------------------

  handle(IPC.viewOpenProfile, (_e, rawId, rawOpts) => {
    const id = idSchema.parse(rawId)
    const profile = ctx.db.getProfile(id)
    if (!profile) throw new Error('Profil tidak ditemukan')
    const opts = rawOpts as { targetUrl?: string } | undefined
    const res = ctx.views.openProfile(profile, opts)
    if (res.deferred) {
      emitUiCommand(ctx, { type: 'page-deferred', profileId: id, reason: res.reason ?? 'Sumber daya terbatas' })
    }
    emitSnapshotChanged(ctx)
    return res
  })

  handle<void>(IPC.viewHideActive, () => {
    ctx.views.hideActiveView()
    emitSnapshotChanged(ctx)
  })

  handle<void>(IPC.viewSyncBounds, (_e, rawBounds) => {
    ctx.views.setBounds(boundsSchema.parse(rawBounds ?? null))
  })

  handle<void>(IPC.viewSetOverlayHidden, (_e, hidden) => {
    if (typeof hidden !== 'boolean') throw new Error('Overlay flag harus boolean')
    ctx.views.setOverlayHidden(hidden)
  })

  handle(IPC.viewNavigate, (_e, rawAction, rawForce) => {
    const action = navigateActionSchema.parse(rawAction)
    const res = ctx.views.navigate(action, Boolean(rawForce))
    if (res.needsConfirm && ctx.views.getActiveId()) {
      emitUiCommand(ctx, {
        type: 'open-reload-confirm',
        profileId: ctx.views.getActiveId()!,
        action,
        reasons: res.reasons ?? []
      })
    }
    return res
  })

  handle<void>(IPC.viewSetZoom, (_e, rawZoom) => {
    ctx.views.setZoom(zoomSchema.parse(rawZoom))
  })

  handle<void>(IPC.viewSetKeepAwake, (_e, rawId, enabled) => {
    ctx.views.setKeepAwake(idSchema.parse(rawId), Boolean(enabled))
  })

  handle<void>(IPC.viewSetDirtyPrompt, (_e, rawId, dirty) => {
    ctx.views.setDirtyPrompt(idSchema.parse(rawId), Boolean(dirty))
  })

  handle(IPC.viewHibernateIfSafe, (_e, rawId) => {
    return ctx.views.hibernateIfSafe(idSchema.parse(rawId))
  })

  // -------------------------------------------------------------------------
  // Window Exit Confirmation (RC-01)
  // -------------------------------------------------------------------------

  handle<void>(IPC.windowConfirmExit, (_e, rawAction) => {
    const win = ctx.getWindow()
    if (!win || win.isDestroyed()) return
    if (rawAction === 'minimize') {
      win.minimize()
    } else if (rawAction === 'quit') {
      ctx.allowCloseOnce()
      win.close()
    }
  })
}
