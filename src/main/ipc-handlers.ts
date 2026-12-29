import {
  clipboard,
  dialog,
  ipcMain,
  nativeImage,
  shell,
  type BrowserWindow,
  type IpcMainInvokeEvent
} from 'electron'
import { existsSync } from 'node:fs'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { APP_VERSION } from '../shared/constants'
import { buildProductionKitManifest, pickBestAccountForProject } from '../shared/workflow-compiler'
import {
  appSettingsPatchSchema,
  boundsSchema,
  createProfileSchema,
  idSchema,
  navigateActionSchema,
  updateProfileSchema,
  workflowProjectPatchSchema,
  zoomSchema
} from '../shared/schemas'
import {
  IPC,
  type AppSettings,
  type AuthState,
  type ExitRiskItem,
  type InjectToMuseResult,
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
import type { PackageBuilder } from './core/package-builder'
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
  packages: PackageBuilder
  logger: SanitizedLogger
  getWindow: () => BrowserWindow | null
  allowCloseOnce: () => void
  applyTheme: (theme: AppSettings['theme']) => void
}

const FALLBACK_DRAG_ICON_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='

function buildDragIcon() {
  const iconPath = path.join(__dirname, '../../resources/icon.png')
  if (existsSync(iconPath)) {
    const img = nativeImage.createFromPath(iconPath)
    if (!img.isEmpty()) return img.resize({ width: 48, height: 48 })
  }
  return nativeImage.createFromDataURL(FALLBACK_DRAG_ICON_DATA_URL)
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
      packages: [],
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
    projects: ctx.db.listWorkflowProjects(),
    packages: ctx.db.listPackages(),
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

  // Native OS Drag & Drop untuk file `.zip`
  ipcMain.removeAllListeners(IPC.workflowStartDragZip)
  ipcMain.on(IPC.workflowStartDragZip, (event, rawPackageId) => {
    const win = ctx.getWindow()
    if (!win || win.isDestroyed() || event.sender !== win.webContents) return
    try {
      const rec = ctx.db.getPackage(idSchema.parse(rawPackageId))
      if (!rec || !existsSync(rec.zipPath)) return
      event.sender.startDrag({
        file: rec.zipPath,
        icon: buildDragIcon()
      })
    } catch {
      // ignore invalid drag id
    }
  })

  // Workspace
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
      title: 'Pilih Folder Galeri & Paket ZIP',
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
    const rec = ctx.db.getMediaById(idSchema.parse(rawMediaId))
    if (!rec) return
    shell.showItemInFolder(ctx.media.resolveFullPath(rec.relativePath))
  })

  handle<void>(IPC.workspaceCopyText, (_e, rawText) => {
    if (typeof rawText === 'string') clipboard.writeText(rawText)
  })

  // Profiles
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
    const updated = ctx.db.updateProfile(idSchema.parse(rawId), updateProfileSchema.parse(rawPatch))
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
    emitRuntime(ctx, id, ctx.views.getRuntimeStatus(id))
    emitSnapshotChanged(ctx)
  })

  handle(IPC.profilesDelete, async (_e, rawId, rawOpts) => {
    const id = idSchema.parse(rawId)
    const opts = (rawOpts as { deleteMedia?: boolean }) ?? {}
    const rt = ctx.views.getRuntimeStatus(id)
    const blockers = rt.protection.reasons.filter((r) => r !== 'Keep Awake aktif')
    if (blockers.length > 0) return { ok: false, blockedReasons: blockers }
    ctx.views.destroyView(id)
    if (opts.deleteMedia) {
      const owned = ctx.db.listMedia().filter((m) => m.profileId === id)
      for (const m of owned) await ctx.media.deleteMedia(m.id)
    }
    ctx.db.deleteProfileTransactional(id, { deleteMedia: Boolean(opts.deleteMedia) })
    await ctx.sessions.purgePartitionOnDelete(id)
    emitSnapshotChanged(ctx)
    return { ok: true }
  })

  handle<void>(IPC.profilesClearCacheOnly, async (_e, rawId) => {
    await ctx.sessions.clearCacheOnly(idSchema.parse(rawId))
  })

  handle<void>(IPC.profilesShowContextMenu, (_e, rawId) => {
    const id = idSchema.parse(rawId)
    const profile = ctx.db.getProfile(id)
    if (!profile) return
    const rt = ctx.views.getRuntimeStatus(id)
    showProfileContextMenu(ctx.getWindow(), profile, rt, {
      onOpenMuse: () => emitUiCommand(ctx, { type: 'navigate', screen: 'muse', profileId: id }),
      onToggleRendering: () => {
        ctx.views.setRendering(id, !rt.isRendering, rt.activeProjectId)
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
        })
      },
      onDelete: () => emitUiCommand(ctx, { type: 'open-delete-profile', profileId: id })
    })
  })

  // Projects & ZIP Packages
  handle(IPC.workflowCreateProject, (_e, rawInput) => {
    const input = rawInput as { title?: string; promptText?: string }
    const proj = ctx.db.createWorkflowProject({
      title: String(input?.title ?? 'Proyek Video Baru').trim() || 'Proyek Video Baru',
      promptText: typeof input?.promptText === 'string' ? input.promptText : ''
    })
    emitSnapshotChanged(ctx)
    return proj
  })

  handle(IPC.workflowUpdateProject, (_e, rawId, rawPatch) => {
    const id = idSchema.parse(rawId)
    const patch = workflowProjectPatchSchema.parse(rawPatch)
    const updated = ctx.db.updateWorkflowProject(id, patch)
    emitSnapshotChanged(ctx)
    return updated
  })

  handle(IPC.workflowDuplicateProject, (_e, rawId) => {
    const dup = ctx.db.duplicateWorkflowProject(idSchema.parse(rawId))
    emitSnapshotChanged(ctx)
    return dup
  })

  handle<void>(IPC.workflowDeleteProject, (_e, rawId) => {
    ctx.db.deleteWorkflowProject(idSchema.parse(rawId))
    emitSnapshotChanged(ctx)
  })

  handle(IPC.workflowBuildZip, async (_e, rawProjectId) => {
    const res = await ctx.packages.buildForProject(idSchema.parse(rawProjectId))
    if (res.ok) emitSnapshotChanged(ctx)
    return res
  })

  handle<InjectToMuseResult>(IPC.workflowInjectToMuse, async (_e, rawInput) => {
    const payload = rawInput as { projectId?: string; autoSend?: boolean }
    const project = ctx.db.getWorkflowProject(idSchema.parse(payload?.projectId))
    if (!project) {
      return { ok: false, fileAttached: false, promptInserted: false, sent: false, message: 'Proyek tidak ditemukan.' }
    }

    let pkg = project.lastPackageId ? ctx.db.getPackage(project.lastPackageId) : null
    if (!pkg || !pkg.existsOnDisk) {
      const built = await ctx.packages.buildForProject(project.id)
      if (!built.ok || !built.pkg) {
        return {
          ok: false,
          fileAttached: false,
          promptInserted: false,
          sent: false,
          message: built.reason ?? 'Gagal merakit paket ZIP.'
        }
      }
      pkg = built.pkg
    }

    const manifest = buildProductionKitManifest(project, ctx.media.listWithDiskStatus())
    const promptText = project.customHandoffPrompt?.trim() || manifest.defaultHandoffPrompt
    clipboard.writeText(promptText)

    const result = await ctx.views.injectZipAndPromptToActiveMuse({
      zipPath: pkg.zipPath,
      zipName: pkg.zipName,
      promptText,
      autoSend: Boolean(payload?.autoSend)
    })

    if (result.ok) {
      ctx.db.updateWorkflowProject(project.id, { status: project.status === 'done' ? 'done' : 'in_muse' })
      emitSnapshotChanged(ctx)
    }
    emitUiCommand(ctx, {
      type: 'toast',
      message: result.message,
      tone: result.ok ? 'success' : 'error'
    })
    return result
  })

  handle(IPC.workflowExportZipCopy, async (_e, rawPackageId) => {
    const rec = ctx.db.getPackage(idSchema.parse(rawPackageId))
    if (!rec || !existsSync(rec.zipPath)) return { ok: false }
    const win = ctx.getWindow()
    const save = await dialog.showSaveDialog(win!, {
      title: 'Simpan Salinan Paket ZIP',
      defaultPath: rec.zipName,
      filters: [{ name: 'Arsip ZIP', extensions: ['zip'] }]
    })
    if (save.canceled || !save.filePath) return { ok: false }
    await fs.copyFile(rec.zipPath, save.filePath)
    return { ok: true, filePath: save.filePath }
  })

  handle<void>(IPC.workflowRevealZip, (_e, rawPackageId) => {
    const rec = ctx.db.getPackage(idSchema.parse(rawPackageId))
    if (!rec || !existsSync(rec.zipPath)) return
    shell.showItemInFolder(rec.zipPath)
  })

  handle<void>(IPC.workflowOpenFolder, async (_e, rawPackageId) => {
    const rec = ctx.db.getPackage(idSchema.parse(rawPackageId))
    if (!rec || !existsSync(rec.folderPath)) return
    await shell.openPath(rec.folderPath)
  })

  handle(IPC.workflowCopyZipPath, (_e, rawPackageId) => {
    const rec = ctx.db.getPackage(idSchema.parse(rawPackageId))
    if (!rec) throw new Error('Paket ZIP tidak ditemukan.')
    clipboard.writeText(rec.zipPath)
    return rec.zipPath
  })

  handle<void>(IPC.workflowDeletePackage, async (_e, rawPackageId) => {
    await ctx.packages.deletePackage(idSchema.parse(rawPackageId))
    emitSnapshotChanged(ctx)
  })

  handle(IPC.workflowLaunchInMuse, async (_e, rawInput) => {
    const payload = rawInput as {
      projectId?: string
      profileId?: string | null
      autoInject?: boolean
      autoSend?: boolean
    }
    const projectId = idSchema.parse(payload?.projectId)
    const project = ctx.db.getWorkflowProject(projectId)
    if (!project) return { ok: false, reason: 'Proyek tidak ditemukan.' }

    const profiles = ctx.db.listProfiles()
    if (profiles.length === 0) {
      return { ok: false, reason: 'Tambahkan minimal 1 akun Muse terlebih dahulu.' }
    }

    let pkg = project.lastPackageId ? ctx.db.getPackage(project.lastPackageId) : null
    if (!pkg || !pkg.existsOnDisk) {
      const built = await ctx.packages.buildForProject(project.id)
      if (!built.ok || !built.pkg) return { ok: false, reason: built.reason ?? 'Gagal merakit paket ZIP.' }
      pkg = built.pkg
    }

    const chosen =
      (payload.profileId ? ctx.db.getProfile(payload.profileId) : null) ??
      pickBestAccountForProject(profiles, ctx.views.getAllRuntime(), project.assignedProfileId) ??
      profiles[0]

    const manifest = buildProductionKitManifest(project, ctx.media.listWithDiskStatus())
    const handoffPrompt = project.customHandoffPrompt?.trim() || manifest.defaultHandoffPrompt
    clipboard.writeText(handoffPrompt)

    const openRes = ctx.views.openProfile(chosen, { activeProjectId: project.id })
    if (openRes.deferred) {
      return { ok: false, reason: openRes.reason ?? 'RAM terbatas untuk membuka halaman Muse.' }
    }

    ctx.db.updateWorkflowProject(project.id, {
      assignedProfileId: chosen.id,
      status: project.status === 'done' ? 'done' : 'in_muse'
    })
    emitSnapshotChanged(ctx)
    emitUiCommand(ctx, { type: 'navigate', screen: 'muse', profileId: chosen.id, projectId: project.id })

    if (payload.autoInject) {
      await ctx.views.waitUntilReadyForInject(chosen.id)
      const injectRes = await ctx.views.injectZipAndPromptToActiveMuse({
        zipPath: pkg.zipPath,
        zipName: pkg.zipName,
        promptText: handoffPrompt,
        autoSend: Boolean(payload.autoSend)
      })
      emitUiCommand(ctx, {
        type: 'toast',
        message: injectRes.message,
        tone: injectRes.ok ? 'success' : 'info'
      })
      return { ok: true, profileId: chosen.id, packageId: pkg.id, inject: injectRes }
    }

    emitUiCommand(ctx, {
      type: 'toast',
      message: `ZIP “${pkg.zipName}” siap diseret & instruksi sudah disalin ke clipboard (${chosen.alias}).`,
      tone: 'success'
    })
    return { ok: true, profileId: chosen.id, packageId: pkg.id }
  })

  // Media Vault
  handle(IPC.mediaImportReferences, async (_e, rawProfileId) => {
    const win = ctx.getWindow()
    const picked = await dialog.showOpenDialog(win!, {
      title: 'Impor Bahan Referensi (Gambar / Video / Audio)',
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: 'Media Referensi', extensions: ['png', 'jpg', 'jpeg', 'webp', 'mp4', 'mov', 'webm', 'mp3', 'wav', 'm4a'] },
        { name: 'Semua Berkas', extensions: ['*'] }
      ]
    })
    if (picked.canceled || picked.filePaths.length === 0) return { imported: [], skipped: [] }
    const profileId = typeof rawProfileId === 'string' && rawProfileId ? rawProfileId : null
    const imported: MediaItem[] = []
    const skipped: Array<{ name: string; reason: string }> = []
    for (const filePath of picked.filePaths) {
      const res = await ctx.media.importFileAtomic(filePath, { profileId, assetKind: 'reference' })
      if (res.ok && res.item) imported.push(res.item)
      else skipped.push({ name: path.basename(filePath), reason: res.reason ?? 'Dilewati' })
    }
    emitSnapshotChanged(ctx)
    return { imported, skipped }
  })

  handle(IPC.mediaImportPaths, async (_e, rawPaths, rawProfileId) => {
    const filePaths = Array.isArray(rawPaths) ? rawPaths.filter((p): p is string => typeof p === 'string' && p.length > 0) : []
    if (filePaths.length === 0) return { imported: [], skipped: [] }
    const profileId = typeof rawProfileId === 'string' && rawProfileId ? rawProfileId : null
    const imported: MediaItem[] = []
    const skipped: Array<{ name: string; reason: string }> = []
    for (const filePath of filePaths.slice(0, 40)) {
      const res = await ctx.media.importFileAtomic(filePath, { profileId, assetKind: 'reference' })
      if (res.ok && res.item) imported.push(res.item)
      else skipped.push({ name: path.basename(filePath), reason: res.reason ?? 'Dilewati' })
    }
    emitSnapshotChanged(ctx)
    return { imported, skipped }
  })

  handle<void>(IPC.mediaAttachToProject, (_e, rawMediaId, rawProjectId) => {
    const mediaId = idSchema.parse(rawMediaId)
    const projectId = idSchema.parse(rawProjectId)
    const proj = ctx.db.getWorkflowProject(projectId)
    if (!proj) throw new Error('Proyek tidak ditemukan')
    if (proj.references.some((r) => r.mediaId === mediaId)) return
    ctx.db.updateWorkflowProject(projectId, {
      references: [...proj.references, { mediaId, note: '' }]
    })
    emitSnapshotChanged(ctx)
  })

  handle<void>(IPC.mediaDelete, async (_e, rawId) => {
    await ctx.media.deleteMedia(idSchema.parse(rawId))
    emitSnapshotChanged(ctx)
  })

  handle(IPC.mediaCopyPath, (_e, rawId) => {
    const rec = ctx.db.getMediaById(idSchema.parse(rawId))
    if (!rec) throw new Error('Media tidak ditemukan')
    const full = ctx.media.resolveFullPath(rec.relativePath)
    clipboard.writeText(full)
    return full
  })

  // Backups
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
    const opts = (rawOpts as { passphrase?: string; profiles?: boolean; studio?: boolean; settings?: boolean }) ?? {}
    const res = await ctx.backups.restoreFromBackup(idSchema.parse(rawBackupId), opts)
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

  // Views & Hibernation
  handle(IPC.viewOpenProfile, (_e, rawId, rawOpts) => {
    const id = idSchema.parse(rawId)
    const profile = ctx.db.getProfile(id)
    if (!profile) throw new Error('Profil tidak ditemukan')
    const opts = rawOpts as { targetUrl?: string; activeProjectId?: string | null } | undefined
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

  handle<void>(IPC.viewSetRendering, (_e, rawId, enabled, rawProjectId) => {
    const id = idSchema.parse(rawId)
    const projectId =
      typeof rawProjectId === 'string' && rawProjectId ? rawProjectId : rawProjectId === null ? null : undefined
    ctx.views.setRendering(id, Boolean(enabled), projectId)
    if (projectId && typeof projectId === 'string') {
      ctx.db.updateWorkflowProject(projectId, { status: enabled ? 'rendering' : 'in_muse' })
    }
    emitSnapshotChanged(ctx)
  })

  handle<void>(IPC.viewSetActiveProject, (_e, rawId, rawProjectId) => {
    ctx.views.setActiveProject(idSchema.parse(rawId), typeof rawProjectId === 'string' && rawProjectId ? rawProjectId : null)
  })

  handle(IPC.viewHibernateAllIdle, () => {
    const released = ctx.views.hibernateAllSafeHidden(false)
    emitSnapshotChanged(ctx)
    return released
  })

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
