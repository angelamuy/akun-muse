import type { AspectRatio, ProfileIconName, ShotDuration } from './constants'
import type {
  ApertureId,
  AtmosphereTagId,
  AudioMode,
  CameraAngleId,
  CameraRigId,
  LensFocalId,
  LightingPresetId,
  MotionSpeed,
  ReferenceRole,
  ShotSizeId
} from './cinema-catalog'

export type Language = 'id' | 'en'
export type ThemeMode = 'light' | 'dark' | 'system'
export type PerformanceMode = 'balanced' | 'eco'
export type AppScreen = 'workflow' | 'muse' | 'packages' | 'accounts'
export type WorkflowStep = 1 | 2 | 3 | 4 | 5

export type AuthState = 'unknown' | 'authenticated' | 'login_required'
export type ProjectStatus = 'editing' | 'packaged' | 'in_muse' | 'rendering' | 'done'
export type SceneStage = 'opening' | 'buildup' | 'climax' | 'closing'
export type SceneTransition = 'clean_cut' | 'match_cut' | 'single_take' | 'whip_pan' | 'dissolve' | 'fade_black'
export type AssetKind = 'output' | 'reference'
export type MediaKind = 'image' | 'video' | 'audio' | 'other'
export type DownloadState = 'not_local' | 'downloading' | 'saved_local' | 'interrupted'

export interface AppSettings {
  theme: ThemeMode
  language: Language
  sidebarCompact: boolean
  performanceMode: PerformanceMode
  baseUrl: string
  customMediaDir: string | null
  assistDockOpen: boolean
}

export interface ProfileRecord {
  id: string
  alias: string
  avatarColor: string
  icon: ProfileIconName
  sortOrder: number
  lastUrl: string
  zoomFactor: number
  authState: AuthState
  authCheckedAtUtc: number | null
  sessionEpoch: number
  cooldownUntilUtc: number | null
  cooldownNote: string | null
  lastUsedAtUtc: number | null
  createdAtUtc: number
  updatedAtUtc: number
  sourceLegacyId: string | null
}

export interface VisualStyleSpec {
  cameraRig: CameraRigId
  lensFocal: LensFocalId
  aperture: ApertureId
  lighting: LightingPresetId
  atmosphere: AtmosphereTagId[]
  consistencyRules: string
  negativeRules: string
}

export interface ProjectReferenceAsset {
  mediaId: string
  role: ReferenceRole
  note: string
  applyToAllScenes: boolean
}

export interface WorkflowScene {
  id: string
  stage: SceneStage
  title: string
  durationSec: ShotDuration
  subjectAction: string
  setting: string
  cameraMotionId: string
  motionSpeed: MotionSpeed
  shotSize: ShotSizeId
  cameraAngle: CameraAngleId
  transition: SceneTransition
  audioDetail: string
  referenceMediaIds: string[]
}

export interface WorkflowProject {
  id: string
  title: string
  storySummary: string
  templateId: string | null
  aspectRatio: AspectRatio
  audioMode: AudioMode
  visualStyle: VisualStyleSpec
  scenes: WorkflowScene[]
  references: ProjectReferenceAsset[]
  customHandoffPrompt: string | null
  currentStep: WorkflowStep
  lastPackageId: string | null
  assignedProfileId: string | null
  outputMediaId: string | null
  status: ProjectStatus
  createdAtUtc: number
  updatedAtUtc: number
}

export interface ProductionPackage {
  id: string
  projectId: string
  projectTitle: string
  folderPath: string
  zipPath: string
  zipName: string
  zipSizeBytes: number
  sceneCount: number
  assetCount: number
  totalDurationSec: number
  existsOnDisk?: boolean
  createdAtUtc: number
}

export interface MediaItem {
  id: string
  profileId: string | null
  shotId: string | null
  assetKind: AssetKind
  mediaKind: MediaKind
  detachedFromAlias: string | null
  relativePath: string
  originalName: string
  mimeType: string | null
  sizeBytes: number
  sha256: string
  downloadState: DownloadState
  vaultUrl: string
  existsOnDisk?: boolean
  createdAtUtc: number
}

export interface ProfileProtectionState {
  reasons: string[]
  keepAwake: boolean
  isRendering: boolean
  hasActiveLogin: boolean
  hasActiveDownload: boolean
}

export type PageLifecycleState = 'sleeping' | 'loading' | 'active' | 'crashed'

export interface ProfileRuntimeStatus {
  pageState: PageLifecycleState
  keepAwake: boolean
  isRendering: boolean
  activeProjectId: string | null
  currentUrl: string
  canGoBack: boolean
  canGoForward: boolean
  protection: ProfileProtectionState
}

export type RuntimeMap = Record<string, ProfileRuntimeStatus>

export type PressureLevel = 'normal' | 'pressured' | 'critical'

export interface ResourceMetrics {
  pressure: PressureLevel
  systemFreeRamGiB: number
  systemTotalRamGiB: number
  systemCpuPct: number
  appRamMB: number
  appCpuPct: number
  diskFreeBytes: number | null
  diskWarningActive: boolean
  online: boolean
  sampledAtUtc: number
  estimatedPageCostMB: number | null
  livePageCount: number
  protectedPageCount: number
}

export interface BackupRecord {
  id: string
  filePath: string
  kind: 'pre_change' | 'auto' | 'manual'
  schemaVersion: number
  sha256: string
  scopeJson: string
  encrypted: boolean
  verified: boolean
  pinnedForUpdate: boolean
  createdAtUtc: number
}

export interface LegacyProfileEntry {
  legacyId: string
  alias: string
  folderName: string | null
  avatarColor: string
  lastUrl: string
  zoomFactor: number
  alreadyImported: boolean
  aliasConflict: boolean
  hasPartitionOnDisk: boolean
}

export interface MigrationPreview {
  sourcePath: string
  supported: boolean
  reason: string | null
  currentCount: number
  maxProfiles: number
  remainingSlots: number
  entries: LegacyProfileEntry[]
  mediaCountRecognized: number
  unsupportedNotes: string[]
}

export interface MigrationResult {
  importedCount: number
  skippedCount: number
  backupId: string | null
  report: Array<{
    legacyId: string
    alias: string
    status: 'imported' | 'skipped_duplicate' | 'skipped_conflict' | 'skipped_limit'
    note: string
  }>
}

export interface ExitRiskItem {
  profileId: string
  alias: string
  reasons: string[]
}

export interface ViewBounds {
  x: number
  y: number
  width: number
  height: number
}

export interface CreateProfileInput {
  alias: string
  avatarColor: string
  icon: ProfileIconName
}

export type ProfileUpdatePatch = Partial<Pick<ProfileRecord, 'alias' | 'avatarColor' | 'icon' | 'sortOrder'>>

export interface RecoveryInfo {
  dbCorrupted: boolean
  corruptReason: string | null
  lastVerifiedBackup: BackupRecord | null
}

export interface StorageInfo {
  dataRoot: string
  dbPath: string
  mediaDir: string
  backupsDir: string
  logsDir: string
  diskFreeBytes: number | null
}

export interface WorkspaceSnapshot {
  appVersion: string
  settings: AppSettings
  profiles: ProfileRecord[]
  projects: WorkflowProject[]
  packages: ProductionPackage[]
  media: MediaItem[]
  backups: BackupRecord[]
  runtime: RuntimeMap
  metrics: ResourceMetrics
  recovery: RecoveryInfo
  storage: StorageInfo
}

export type NavigateAction = 'back' | 'forward' | 'reload' | 'hard-reload' | 'home'

export type UiCommand =
  | { type: 'navigate'; screen: AppScreen; profileId?: string; projectId?: string }
  | { type: 'open-profile-modal'; mode: 'create' }
  | { type: 'open-profile-modal'; mode: 'edit'; profileId: string }
  | { type: 'open-delete-profile'; profileId: string }
  | { type: 'open-exit-confirm'; risks: ExitRiskItem[] }
  | { type: 'open-reload-confirm'; profileId: string; action: NavigateAction; reasons: string[] }
  | { type: 'toast'; message: string; tone: 'info' | 'success' | 'error' }
  | { type: 'shortcut-cycle-profile'; direction: 1 | -1 }
  | { type: 'page-deferred'; profileId: string; reason: string }

export interface OpenProfileResult {
  opened: boolean
  deferred: boolean
  reason?: string
}

export type WorkflowProjectPatch = Partial<
  Pick<
    WorkflowProject,
    | 'title'
    | 'storySummary'
    | 'templateId'
    | 'aspectRatio'
    | 'audioMode'
    | 'visualStyle'
    | 'scenes'
    | 'references'
    | 'customHandoffPrompt'
    | 'currentStep'
    | 'lastPackageId'
    | 'assignedProfileId'
    | 'outputMediaId'
    | 'status'
  >
>

export interface AkunMuseAPI {
  workspace: {
    getSnapshot: () => Promise<WorkspaceSnapshot>
    updateSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>
    pickMediaFolder: () => Promise<string | null>
    openFolder: (kind: 'data' | 'media' | 'backups' | 'logs' | 'file', targetPath?: string) => Promise<void>
    revealFile: (mediaId: string) => Promise<void>
    copyText: (text: string) => Promise<void>
  }
  profiles: {
    create: (input: CreateProfileInput) => Promise<ProfileRecord>
    update: (id: string, patch: ProfileUpdatePatch) => Promise<ProfileRecord>
    setAuthState: (id: string, state: AuthState) => Promise<void>
    setCooldown: (id: string, cooldownUntilUtc: number | null, note?: string | null) => Promise<ProfileRecord>
    logout: (id: string) => Promise<void>
    delete: (id: string, opts: { deleteMedia: boolean }) => Promise<{ ok: boolean; blockedReasons?: string[] }>
    clearCacheOnly: (id: string) => Promise<void>
    showContextMenu: (id: string) => Promise<void>
  }
  workflow: {
    createProject: (input: { title: string; templateId?: string | null }) => Promise<WorkflowProject>
    updateProject: (id: string, patch: WorkflowProjectPatch) => Promise<WorkflowProject>
    duplicateProject: (id: string) => Promise<WorkflowProject>
    deleteProject: (id: string) => Promise<void>
    buildZipPackage: (projectId: string) => Promise<{ ok: boolean; pkg?: ProductionPackage; reason?: string }>
    exportZipCopy: (packageId: string) => Promise<{ ok: boolean; filePath?: string }>
    revealPackageZip: (packageId: string) => Promise<void>
    openPackageFolder: (packageId: string) => Promise<void>
    copyPackageZipPath: (packageId: string) => Promise<string>
    deletePackage: (packageId: string) => Promise<void>
    launchPackageInMuse: (input: { projectId: string; profileId?: string | null }) => Promise<{ ok: boolean; profileId?: string; packageId?: string; reason?: string }>
  }
  media: {
    importReferences: (profileId?: string | null) => Promise<{ imported: MediaItem[]; skipped: Array<{ name: string; reason: string }> }>
    attachToProject: (mediaId: string, projectId: string, role: ReferenceRole) => Promise<void>
    delete: (mediaId: string) => Promise<void>
    copyPath: (mediaId: string) => Promise<string>
  }
  backup: {
    createManual: (opts: { includeMediaIds: string[]; passphrase?: string; label?: string }) => Promise<BackupRecord>
    restore: (backupId: string, opts: { passphrase?: string; profiles?: boolean; studio?: boolean; settings?: boolean }) => Promise<{ ok: boolean; message: string }>
    exportEncryptedDialog: (opts: { includeMediaIds: string[]; passphrase: string }) => Promise<{ ok: boolean; filePath?: string; message: string }>
  }
  view: {
    openProfile: (profileId: string, opts?: { targetUrl?: string; activeProjectId?: string | null }) => Promise<OpenProfileResult>
    hideActive: () => Promise<void>
    syncBounds: (bounds: ViewBounds | null) => Promise<void>
    setOverlayHidden: (hidden: boolean) => Promise<void>
    navigate: (action: NavigateAction, force?: boolean) => Promise<{ ok: boolean; needsConfirm?: boolean; reasons?: string[] }>
    setZoom: (zoomFactor: number) => Promise<void>
    setKeepAwake: (profileId: string, enabled: boolean) => Promise<void>
    setRendering: (profileId: string, enabled: boolean, projectId?: string | null) => Promise<void>
    setActiveProject: (profileId: string, projectId: string | null) => Promise<void>
    hibernateAllIdle: () => Promise<number>
  }
  window: {
    confirmExit: (action: 'cancel' | 'minimize' | 'quit') => Promise<void>
  }
  events: {
    onSnapshotChanged: (cb: () => void) => () => void
    onRuntimeUpdate: (cb: (payload: { profileId: string; status: ProfileRuntimeStatus }) => void) => () => void
    onMetricsUpdate: (cb: (metrics: ResourceMetrics) => void) => () => void
    onUiCommand: (cb: (cmd: UiCommand) => void) => () => void
  }
}

export const IPC = {
  workspaceGetSnapshot: 'workspace:get-snapshot',
  workspaceUpdateSettings: 'workspace:update-settings',
  workspacePickMediaFolder: 'workspace:pick-media-folder',
  workspaceOpenFolder: 'workspace:open-folder',
  workspaceRevealFile: 'workspace:reveal-file',
  workspaceCopyText: 'workspace:copy-text',
  profilesCreate: 'profiles:create',
  profilesUpdate: 'profiles:update',
  profilesSetAuthState: 'profiles:set-auth-state',
  profilesSetCooldown: 'profiles:set-cooldown',
  profilesLogout: 'profiles:logout',
  profilesDelete: 'profiles:delete',
  profilesClearCacheOnly: 'profiles:clear-cache-only',
  profilesShowContextMenu: 'profiles:show-context-menu',
  workflowCreateProject: 'workflow:create-project',
  workflowUpdateProject: 'workflow:update-project',
  workflowDuplicateProject: 'workflow:duplicate-project',
  workflowDeleteProject: 'workflow:delete-project',
  workflowBuildZip: 'workflow:build-zip',
  workflowExportZipCopy: 'workflow:export-zip-copy',
  workflowRevealZip: 'workflow:reveal-zip',
  workflowOpenFolder: 'workflow:open-folder',
  workflowCopyZipPath: 'workflow:copy-zip-path',
  workflowDeletePackage: 'workflow:delete-package',
  workflowLaunchInMuse: 'workflow:launch-in-muse',
  mediaImportReferences: 'media:import-references',
  mediaAttachToProject: 'media:attach-to-project',
  mediaDelete: 'media:delete',
  mediaCopyPath: 'media:copy-path',
  backupCreateManual: 'backup:create-manual',
  backupRestore: 'backup:restore',
  backupExportEncrypted: 'backup:export-encrypted',
  viewOpenProfile: 'view:open-profile',
  viewHideActive: 'view:hide-active',
  viewSyncBounds: 'view:sync-bounds',
  viewSetOverlayHidden: 'view:set-overlay-hidden',
  viewNavigate: 'view:navigate',
  viewSetZoom: 'view:set-zoom',
  viewSetKeepAwake: 'view:set-keep-awake',
  viewSetRendering: 'view:set-rendering',
  viewSetActiveProject: 'view:set-active-project',
  viewHibernateAllIdle: 'view:hibernate-all-idle',
  windowConfirmExit: 'window:confirm-exit',
  eventSnapshotChanged: 'event:snapshot-changed',
  eventRuntimeUpdate: 'event:runtime-update',
  eventMetricsUpdate: 'event:metrics-update',
  eventUiCommand: 'event:ui-command'
} as const
