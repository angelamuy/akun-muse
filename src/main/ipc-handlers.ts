import { clipboard, dialog, ipcMain, shell, type BrowserWindow, type IpcMainInvokeEvent } from 'electron'
import path from 'node:path'
import { APP_VERSION } from '../shared/constants'
import { pickBestAccountForShot } from '../shared/cinema-compiler'
import {
  appSettingsPatchSchema,
  boundsSchema,
  createProfileSchema,
  createProjectSchema,
  createShotSchema,
  idSchema,
  navigateActionSchema,
  updateProfileSchema,
  updateProjectSchema,
  updateShotSchema,
  zoomSchema
} from '../shared/schemas'
import {
  IPC,
  type AppSettings,
  type AuthState,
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
import type { SanitizedLogger } from './core/logger'
import type { MediaManager } from './core/media-manager'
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
  logger: SanitizedLogger
  getWindow: () => BrowserWindow | null
  allowCloseOnce: () => void
  applyTheme: (theme: AppSettings['theme']) => void
}

function okSender(ctx: IpcContext, event: IpcMainInvokeEvent): boolean {
  const win = ctx.getWindow()
  return !!win && !win.isDestroyed() && event.sender === win.webContents
}

export function emitSnapshotChanged(ctx: IpcContext): void {
  const win = ctx.getWindow()
  if (win && !win.isDestroyed()) win.webContents.send(IPC.eventSnapshotChanged)
}

export function emitRuntime(ctx: IpcContext, profileId: string, status: ProfileRuntimeStatus): void {
  const win = ctx.getWindow()
  if (win && !win.isDestroyed()) win.webContents.send(IPC.eventRuntimeUpdate, { profileId, status })
}

export function emitMetrics(ctx: IpcContext, metrics: ResourceMetrics): void {
  const win = ctx.getWindow()
  if (win && !win.isDestroyed()) win.webContents.send(IPC.eventMetricsUpdate, metrics)
}

export function emitUiCommand(ctx: IpcContext, cmd: UiCommand): void {
  const win = ctx.getWindow()
  if (win && !win.isDestroyed()) win.webContents.send(IPC.eventUiCommand, cmd)
}

export function computeExitRisks(ctx: IpcContext): ExitRiskItem[] {
  return ctx.views.getAllExitRisks()
}

function buildRecoveryInfo(ctx: IpcContext): RecoveryInfo {
  if (ctx.db.isCorrupted()) {
    return {
      dbCorrupted: true,
      corruptReason: ctx.db.getCorruptReason(),
      lastVerifiedBackup: null
    }
  }
  const backups = ctx.db.listBackups().filter((b) => b.verified)
  return {
    dbCorrupted: false,
    corruptReason: null,
    lastVerifiedBackup: backups[0] ?? null
  }
}

function buildSnapshot(ctx: IpcContext): WorkspaceSnapshot {
  const metrics = ctx.resources.getMetrics()
  const storage = {
    dataRoot: ctx.dataRoot,
    dbPath: ctx.db.dbPath,
    mediaDir: ctx.media.getMediaRoot(),
    backupsDir: ctx.backups.backupsDir,
    logsDir: ctx.logger.logsDir,
    diskFreeBytes: metrics.diskFreeBytes
  }
  if (ctx.db.isCorrupted()) {
    return {
      appVersion: APP_VERSION,
      settings: {
        theme: 'dark',
        language: 'id',
        sidebarCompact: false,
        performanceMode: 'balanced',
        baseUrl: 'https://muse.ai',
        customMediaDir: null,
        assistDockOpen: true
      },
      profiles: [],
      projects: [],
      shots: [],
      media: [],
      backups: [],
      runtime: {},
      metrics,
      recovery: buildRecoveryInfo(ctx),
      storage
    }
  }
  return {
    appVersion: APP_VERSION,
    settings: ctx.db.getSettings(),
    profiles: ctx.db.listProfiles(),
    projects: ctx.db.listProjects(),
    shots: ctx.db.listShots(),
    media: ctx.media.listWithDiskStatus(),
    backups: ctx.db.listBackups(),
    runtime: ctx.views.getAllRuntime(),
    metrics,
    recovery: buildRecoveryInfo(ctx),
    storage
  }
}

export function registerIpcHandlers(ctx: IpcContext): void {
  const handle = <T>(channel: string, fn: (event: IpcMainInvokeEvent, ...args: unknown[]) => Promise<T> | T): void => {
    ipcMain.removeHandler(channel)
    ipcMain.handle(channel, async (event, ...args) => {
      if (!okSender(ctx, event)) throw new Error('Pengirim IPC tidak diizinkan')
      return fn(event, ...args)
    })
  }

  // -------------------------------------------------------------------------
  // Workspace
  // -------------------------------------------------------------------------

  handle(IPC.workspaceGetSnapshot, () => buildSnapshot(ctx))

  handle(IPC.workspaceUpdateSettings, (_e, rawPatch) => {
    const patch = appSettingsPatchSchema.parse(rawPatch)
    const next = ctx.db.updateSettings(patch)
    if (patch.theme) ctx.applyTheme(next.theme)
    if (patch.customMediaDir !== undefined) {
      ctx.media.setMediaRoot(next.customMediaDir || path.join(ctx.dataRoot, 'media'))
    }
    emitSnapshotChanged(ctx)
    return next
  })

  handle(IPC.workspacePickMediaFolder, async () => {
    const win = ctx.getWindow()
    const picked = await dialog.showOpenDialog(win!, {
      title: 'Pilih Folder Galeri & Aset Media',
      properties: ['openDirectory', 'createDirectory']
    })
    if (picked.canceled || !picked.filePaths[0]) return null
    const dir = picked.filePaths[0]
    ctx.db.updateSettings({ customMediaDir: dir })
    ctx.media.setMediaRoot(dir)
    emitSnapshotChanged(ctx)
    return dir
  })

  handle<void>(IPC.workspaceOpenFolder, async (_e, kind, targetPath) => {
    if (kind === 'data') await shell.openPath(ctx.dataRoot)
    else if (kind === 'media') await shell.openPath(ctx.media.getMediaRoot())
    else if (kind === 'backups') await shell.openPath(ctx.backups.backupsDir)
    else if (kind === 'logs') await shell.openPath(ctx.logger.logsDir)
    else if (kind === 'file' && typeof targetPath === 'string') {
      shell.showItemInFolder(ctx.media.resolveFullPath(targetPath))
    }
  })

  handle<void>(IPC.workspaceRevealFile, (_e, rawMediaId) => {
    const id = idSchema.parse(rawMediaId)
    const rec = ctx.db.getMediaById(id)
    if (!rec) return
    shell.showItemInFolder(ctx.media.resolveFullPath(rec.relativePath))
  })

  handle<void>(IPC.workspaceCopyText, (_e, rawText) => {
    if (typeof rawText === 'string') {
      clipboard.writeText(rawText)
    }
  })

  // -------------------------------------------------------------------------
  // Profiles
  // -------------------------------------------------------------------------

  handle(IPC.profilesCreate, (_e, rawInput) => {
    const input = createProfileSchema.parse(rawInput)
    const created = ctx.db.createProfileTransactional({
      alias: input.alias,
      avatarColor: input.avatarColor,
      icon: input.icon,
      authState: 'login_required'
    })
    void ctx.logger.log('profile.created', { profileId: created.id })
    emitSnapshotChanged(ctx)
    return created
  })

  handle(IPC.profilesUpdate, (_e, rawId, rawPatch) => {
    const id = idSchema.parse(rawId)
    const patch = updateProfileSchema.parse(rawPatch)
    const updated = ctx.db.updateProfile(id, patch)
    emitSnapshotChanged(ctx)
    return updated
  })

  handle<void>(IPC.profilesSetAuthState, (_e, rawId, rawState) => {
    const id = idSchema.parse(rawId)
    const state = rawState as AuthState
    if (state !== 'unknown' && state !== 'authenticated' && state !== 'login_required') {
      throw new Error('Status autentikasi tidak valid')
    }
    ctx.db.setProfileAuthState(id, state)
    emitSnapshotChanged(ctx)
  })

  handle(IPC.profilesSetCooldown, (_e, rawId, rawUntil, rawNote) => {
    const id = idSchema.parse(rawId)
    const until =
      rawUntil === null || rawUntil === undefined
        ? null
        : typeof rawUntil === 'number' && Number.isFinite(rawUntil)
          ? rawUntil
          : null
    const note = typeof rawNote === 'string' && rawNote.trim() ? rawNote.trim().slice(0, 120) : null
    const updated = ctx.db.setProfileCooldown(id, until, note)
    emitSnapshotChanged(ctx)
    return updated
  })

  handle<void>(IPC.profilesLogout, async (_e, rawId) => {
    const id = idSchema.parse(rawId)
    ctx.views.destroyView(id)
    await ctx.sessions.clearStorage(id)
    ctx.db.setProfileAuthState(id, 'login_required', { bumpSessionEpoch: true })
    void ctx.logger.log('profile.logout', { profileId: id })
    emitRuntime(ctx, id, ctx.views.getRuntimeStatus(id))
    emitSnapshotChanged(ctx)
  })

  handle(IPC.profilesDelete, async (_e, rawId, rawOpts) => {
    const id = idSchema.parse(rawId)
    const opts = (rawOpts as { deleteMedia?: boolean }) ?? {}
    const rt = ctx.views.getRuntimeStatus(id)
    const blockers = rt.protection.reasons.filter((r) => r !== 'Keep Awake aktif')
    if (blockers.length > 0) {
      return { ok: false, blockedReasons: blockers }
    }
    ctx.views.destroyView(id)
    if (opts.deleteMedia) {
      const owned = ctx.db.listMedia().filter((m) => m.profileId === id)
      for (const m of owned) await ctx.media.deleteMedia(m.id)
    }
    ctx.db.deleteProfileTransactional(id, { deleteMedia: Boolean(opts.deleteMedia) })
    await ctx.sessions.purgePartitionOnDelete(id)
    void ctx.logger.log('profile.deleted', { profileId: id })
    emitSnapshotChanged(ctx)
    return { ok: true }
  })

  handle<void>(IPC.profilesClearCacheOnly, async (_e, rawId) => {
    const id = idSchema.parse(rawId)
    await ctx.sessions.clearCacheOnly(id)
    void ctx.logger.log('profile.cache_cleared', { profileId: id })
  })

  handle<void>(IPC.profilesShowContextMenu, (_e, rawId) => {
    const id = idSchema.parse(rawId)
    const profile = ctx.db.getProfile(id)
    if (!profile) return
    const rt = ctx.views.getRuntimeStatus(id)
    showProfileContextMenu(ctx.getWindow(), profile, rt, {
      onOpenMuse: () => emitUiCommand(ctx, { type: 'navigate', screen: 'muse', profileId: id }),
      onToggleRendering: () => {
        ctx.views.setRendering(id, !rt.isRendering, rt.activeShotId)
        emitSnapshotChanged(ctx)
      },
      onSetCooldown: (minutes) => {
        const until = minutes ? Date.now() + minutes * 60_000 : null
        ctx.db.setProfileCooldown(id, until, minutes ? `Limit (${Math.round(minutes / 60)} jam)` : null)
        emitSnapshotChanged(ctx)
      },
      onHibernate: () => {
        const res = ctx.views.hibernateIfSafe(id, true)
        emitUiCommand(ctx, {
          type: 'toast',
          message: res.released ? `“${profile.alias}” ditidurkan.` : `Dilindungi: ${res.reasons.join(', ')}`,
          tone: res.released ? 'info' : 'error'
        })
      },
      onClearCache: () => {
        void ctx.sessions.clearCacheOnly(id).then(() => {
          emitUiCommand(ctx, { type: 'toast', message: `Cache “${profile.alias}” dibersihkan.`, tone: 'success' })
        })
      },
      onEdit: () => emitUiCommand(ctx, { type: 'open-profile-modal', mode: 'edit', profileId: id }),
      onLogout: () => {
        ctx.views.destroyView(id)
        void ctx.sessions.clearStorage(id).then(() => {
          ctx.db.setProfileAuthState(id, 'login_required', { bumpSessionEpoch: true })
          emitSnapshotChanged(ctx)
          emitUiCommand(ctx, { type: 'toast', message: `Sesi “${profile.alias}” dikeluarkan.`, tone: 'info' })
        })
      },
      onDelete: () => emitUiCommand(ctx, { type: 'open-delete-profile', profileId: id })
    })
  })

  // -------------------------------------------------------------------------
  // Cinema Studio Projects & Shots
  // -------------------------------------------------------------------------

  handle(IPC.studioCreateProject, (_e, rawInput) => {
    const input = createProjectSchema.parse(rawInput)
    const proj = ctx.db.createProject(input)
    emitSnapshotChanged(ctx)
    return proj
  })

  handle(IPC.studioUpdateProject, (_e, rawId, rawPatch) => {
    const id = idSchema.parse(rawId)
    const patch = updateProjectSchema.parse(rawPatch)
    const proj = ctx.db.updateProject(id, patch)
    emitSnapshotChanged(ctx)
    return proj
  })

  handle<void>(IPC.studioDeleteProject, (_e, rawId) => {
    ctx.db.deleteProject(idSchema.parse(rawId))
    emitSnapshotChanged(ctx)
  })

  handle(IPC.studioCreateShot, (_e, rawInput) => {
    const input = createShotSchema.parse(rawInput)
    const shot = ctx.db.createShot(input as Parameters<AppDatabase['createShot']>[0])
    emitSnapshotChanged(ctx)
    return shot
  })

  handle(IPC.studioUpdateShot, (_e, rawId, rawPatch) => {
    const id = idSchema.parse(rawId)
    const patch = updateShotSchema.parse(rawPatch)
    const shot = ctx.db.updateShot(id, patch as Parameters<AppDatabase['updateShot']>[1])
    emitSnapshotChanged(ctx)
    return shot
  })

  handle(IPC.studioDuplicateShot, (_e, rawId) => {
    const shot = ctx.db.duplicateShot(idSchema.parse(rawId))
    emitSnapshotChanged(ctx)
    return shot
  })

  handle<void>(IPC.studioReorderShot, (_e, rawShotId, rawDir) => {
    const dir = rawDir === 'up' ? 'up' : 'down'
    ctx.db.reorderShot(idSchema.parse(rawShotId), dir)
    emitSnapshotChanged(ctx)
  })

  handle<void>(IPC.studioDeleteShot, (_e, rawId) => {
    ctx.db.deleteShot(idSchema.parse(rawId))
    emitSnapshotChanged(ctx)
  })

  handle(IPC.studioLaunchShot, (_e, rawInput) => {
    const payload = rawInput as { shotId?: string; profileId?: string | null }
    const shotId = idSchema.parse(payload.shotId)
    const shot = ctx.db.getShot(shotId)
    if (!shot) return { ok: false, reason: 'Shot tidak ditemukan.' }

    const profiles = ctx.db.listProfiles()
    if (profiles.length === 0) {
      return { ok: false, reason: 'Tambahkan minimal 1 akun Muse terlebih dahulu.' }
    }

    const chosen =
      (payload.profileId ? ctx.db.getProfile(payload.profileId) : null) ??
      pickBestAccountForShot(profiles, ctx.views.getAllRuntime(), shot.assignedProfileId) ??
      profiles[0]

    const finalPrompt = shot.customPromptOverride?.trim() ? shot.customPromptOverride : shot.compiledPrompt
    clipboard.writeText(finalPrompt)

    const openRes = ctx.views.openProfile(chosen, { activeShotId: shot.id })
    if (openRes.deferred) {
      return { ok: false, reason: openRes.reason ?? 'RAM terbatas untuk membuka halaman Muse.' }
    }

    ctx.db.updateShot(shot.id, {
      assignedProfileId: chosen.id,
      status: shot.status === 'done' ? 'done' : 'in_muse'
    })
    emitSnapshotChanged(ctx)
    emitUiCommand(ctx, { type: 'navigate', screen: 'muse', profileId: chosen.id, shotId: shot.id })
    emitUiCommand(ctx, {
      type: 'toast',
      message: `Prompt disalin ke clipboard! Tempel (Ctrl+V) di “${chosen.alias}” & klik Generate.`,
      tone: 'success'
    })
    return { ok: true, profileId: chosen.id }
  })

  // -------------------------------------------------------------------------
  // Media Vault
  // -------------------------------------------------------------------------

  handle(IPC.mediaImportReferences, async (_e, rawProfileId) => {
    const win = ctx.getWindow()
    const picked = await dialog.showOpenDialog(win!, {
      title: 'Impor Aset Referensi (Gambar / Video / Audio)',
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: 'Media Sinema', extensions: ['png', 'jpg', 'jpeg', 'webp', 'mp4', 'mov', 'webm', 'mp3', 'wav', 'm4a'] },
        { name: 'Semua Berkas', extensions: ['*'] }
      ]
    })
    if (picked.canceled || picked.filePaths.length === 0) {
      return { imported: [], skipped: [] }
    }
    const profileId = typeof rawProfileId === 'string' && rawProfileId ? rawProfileId : null
    const imported: MediaItem[] = []
    const skipped: Array<{ name: string; reason: string }> = []
    for (const filePath of picked.filePaths) {
      const res = await ctx.media.importFileAtomic(filePath, {
        profileId,
        assetKind: 'reference'
      })
      if (res.ok && res.item) imported.push(res.item)
      else skipped.push({ name: path.basename(filePath), reason: res.reason ?? 'Dilewati' })
    }
    emitSnapshotChanged(ctx)
    return { imported, skipped }
  })

  handle<void>(IPC.mediaLinkToShot, (_e, rawMediaId, rawShotId, rawRole) => {
    const mediaId = idSchema.parse(rawMediaId)
    const shotId = idSchema.parse(rawShotId)
    const shot = ctx.db.getShot(shotId)
    if (!shot) throw new Error('Shot tidak ditemukan')
    if (rawRole === 'output') {
      ctx.db.linkOutputMediaToShot(mediaId, shotId)
    } else {
      const role = String(rawRole) as 'character' | 'product' | 'first_frame' | 'style' | 'extend_clip'
      const exists = shot.spec.references.some((r) => r.mediaId === mediaId)
      const nextRefs = exists
        ? shot.spec.references.map((r) => (r.mediaId === mediaId ? { ...r, role } : r))
        : [...shot.spec.references, { mediaId, role }]
      ctx.db.updateShot(shotId, { spec: { ...shot.spec, references: nextRefs } })
    }
    emitSnapshotChanged(ctx)
  })

  handle<void>(IPC.mediaDelete, async (_e, rawId) => {
    await ctx.media.deleteMedia(idSchema.parse(rawId))
    emitSnapshotChanged(ctx)
  })

  handle(IPC.mediaCopyPath, (_e, rawId) => {
    const id = idSchema.parse(rawId)
    const rec = ctx.db.getMediaById(id)
    if (!rec) throw new Error('Media tidak ditemukan')
    const full = ctx.media.resolveFullPath(rec.relativePath)
    clipboard.writeText(full)
    return full
  })

  // -------------------------------------------------------------------------
  // Backups
  // -------------------------------------------------------------------------

  handle(IPC.backupCreateManual, async (_e, rawOpts) => {
    const opts = (rawOpts as { includeMediaIds?: string[]; passphrase?: string; label?: string }) ?? {}
    const rec = await ctx.backups.createBackup({
      kind: 'manual',
      includeMediaIds: opts.includeMediaIds ?? [],
      passphrase: opts.passphrase || undefined,
      label: opts.label ?? 'manual'
    })
    emitSnapshotChanged(ctx)
    return rec
  })

  handle(IPC.backupRestore, async (_e, rawBackupId, rawOpts) => {
    const backupId = idSchema.parse(rawBackupId)
    const opts = (rawOpts as { passphrase?: string; profiles?: boolean; studio?: boolean; settings?: boolean }) ?? {}
    const res = await ctx.backups.restoreFromBackup(backupId, opts)
    if (res.ok) emitSnapshotChanged(ctx)
    return res
  })

  handle(IPC.backupExportEncrypted, async (_e, rawOpts) => {
    const opts = rawOpts as { includeMediaIds?: string[]; passphrase?: string }
    if (!opts?.passphrase || opts.passphrase.length < 6) {
      return { ok: false, message: 'Kata sandi enkripsi minimal 6 karakter.' }
    }
    const win = ctx.getWindow()
    const save = await dialog.showSaveDialog(win!, {
      title: 'Simpan Cadangan Terenkripsi',
      defaultPath: `akun-muse-backup-${new Date().toISOString().slice(0, 10)}.ambak.enc`,
      filters: [{ name: 'Cadangan Terenkripsi', extensions: ['enc'] }]
    })
    if (save.canceled || !save.filePath) return { ok: false, message: 'Dibatalkan.' }
    await ctx.backups.exportEncryptedToFile(save.filePath, opts.passphrase, opts.includeMediaIds ?? [])
    emitSnapshotChanged(ctx)
    return { ok: true, filePath: save.filePath, message: 'Cadangan terenkripsi berhasil disimpan.' }
  })

  // -------------------------------------------------------------------------
  // Views & Hibernation
  // -------------------------------------------------------------------------

  handle(IPC.viewOpenProfile, (_e, rawId, rawOpts) => {
    const id = idSchema.parse(rawId)
    const profile = ctx.db.getProfile(id)
    if (!profile) throw new Error('Profil tidak ditemukan')
    const opts = rawOpts as { targetUrl?: string; activeShotId?: string | null } | undefined
    const res = ctx.views.openProfile(profile, opts)
    if (res.deferred) {
      emitUiCommand(ctx, { type: 'page-deferred', profileId: id, reason: res.reason ?? 'RAM terbatas' })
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

  handle<void>(IPC.viewSetRendering, (_e, rawId, enabled, rawShotId) => {
    const id = idSchema.parse(rawId)
    const shotId = typeof rawShotId === 'string' && rawShotId ? rawShotId : rawShotId === null ? null : undefined
    ctx.views.setRendering(id, Boolean(enabled), shotId)
    if (shotId && typeof shotId === 'string') {
      ctx.db.updateShot(shotId, { status: enabled ? 'rendering' : 'in_muse' })
    }
    emitSnapshotChanged(ctx)
  })

  handle<void>(IPC.viewSetActiveShot, (_e, rawId, rawShotId) => {
    ctx.views.setActiveShot(idSchema.parse(rawId), typeof rawShotId === 'string' && rawShotId ? rawShotId : null)
  })

  handle(IPC.viewHibernateAllIdle, () => {
    const released = ctx.views.hibernateAllSafeHidden(false)
    emitSnapshotChanged(ctx)
    return released
  })

  // -------------------------------------------------------------------------
  // Window Exit Confirmation
  // -------------------------------------------------------------------------

  handle<void>(IPC.windowConfirmExit, (_e, rawAction) => {
    const win = ctx.getWindow()
    if (!win || win.isDestroyed()) return
    if (rawAction === 'minimize') win.minimize()
    else if (rawAction === 'quit') {
      ctx.allowCloseOnce()
      win.close()
    }
  })
}
