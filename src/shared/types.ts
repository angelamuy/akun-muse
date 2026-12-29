import type { ProfileIconName } from './constants'

export type Language = 'id' | 'en'
export type ThemeMode = 'light' | 'dark' | 'system'
export type PerformanceMode = 'balanced' | 'eco'
export type AppScreen = 'dashboard' | 'profile-detail' | 'muse' | 'activity' | 'statistics' | 'settings'
export type DashboardFilter = 'all' | 'ready' | 'video_limit' | 'limit' | 'login_required' | 'working' | 'needs_review'

export type CapabilityKey = 'K1' | 'K2' | 'K3' | 'K4' | 'K5' | 'K6'
export type CapabilityStatus = 'verified' | 'unavailable' | 'unproven' | 'temporary_outage'

export interface CapabilityRecord {
  key: CapabilityKey
  title: string
  status: CapabilityStatus
  summary: string
  evidence: string
  fallbackBehavior: string
  checkedAtUtc: number
}

export type AuthState = 'unknown' | 'authenticated' | 'login_required'
export type QuotaType = 'general' | 'video'
export type QuotaStatus = 'unknown' | 'available' | 'limit'
export type QuotaSource = 'official' | 'manual_observation' | 'estimate'
export type SampleQuality =
  | 'valid'
  | 'excluded_topup'
  | 'excluded_plan_change'
  | 'excluded_correction'
  | 'excluded_wide_range'

export interface AppSettings {
  theme: ThemeMode
  language: Language
  sidebarCompact: boolean
  performanceMode: PerformanceMode
  notificationsEnabled: boolean
  autoUpdateCheck: boolean
  baseUrl: string
  customMediaDir: string | null
  allowOfficialAutoSwitch: boolean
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
  lastUsedAtUtc: number | null
  createdAtUtc: number
  updatedAtUtc: number
  sourceLegacyId: string | null
}

export interface QuotaObservation {
  id: string
  profileId: string
  quotaType: QuotaType
  status: QuotaStatus
  remainingPct: number | null
  usedValue: number | null
  capacityValue: number | null
  unit: string | null
  periodRule: string | null
  planName: string | null
  officialResetAtUtc: number | null
  timeZone: string | null
  observedAtUtc: number
  validUntilUtc: number | null
  source: QuotaSource
  ruleVersion: number
  quality: SampleQuality
  seq: number
  sessionEpoch: number
  conflict: boolean
}

export interface LimitTransition {
  id: string
  profileId: string
  quotaType: QuotaType
  fromState: QuotaStatus
  toState: QuotaStatus
  serviceTimeUtc: number | null
  observedAtUtc: number
  uncertaintyStartUtc: number | null
  uncertaintyEndUtc: number | null
  planName: string | null
  periodRule: 'daily' | 'weekly' | string | null
  timeZone: string | null
  scheduleGroup: string | null
  isSharedSchedule: boolean
  cycleKey: string
  sampleQuality: SampleQuality
}

export type JobState =
  | 'draft'
  | 'sending'
  | 'processing'
  | 'needs_action'
  | 'uncertain'
  | 'completed'
  | 'rejected_or_failed'
  | 'closed_locally'

export type DownloadState = 'not_local' | 'downloading' | 'saved_local' | 'interrupted'

export interface VideoJob {
  id: string
  attemptId: string
  profileId: string
  title: string
  promptSummary: string
  status: JobState
  downloadState: DownloadState
  needsPage: boolean
  serverIndependent: boolean
  externalJobRef: string | null
  resultUrl: string | null
  mediaId: string | null
  failureReason: string | null
  supersedesJobId: string | null
  duplicateWarning: boolean
  createdAtUtc: number
  updatedAtUtc: number
}

export interface AppDraft {
  id: string
  profileId: string
  title: string
  content: string
  attachmentMediaIds: string[]
  sourceContextInfo: string | null
  version: number
  updatedAtUtc: number
}

export interface MediaItem {
  id: string
  profileId: string | null
  detachedFromAlias: string | null
  jobId: string | null
  relativePath: string
  originalName: string
  mimeType: string | null
  sizeBytes: number
  sha256: string
  downloadState: DownloadState
  existsOnDisk?: boolean
  refCount?: number
  createdAtUtc: number
}

export interface ActivityEvent {
  id: string
  profileId: string | null
  eventType:
    | 'video_done'
    | 'video_failed'
    | 'limit_general'
    | 'limit_video'
    | 'quota_recovered'
    | 'login_required'
    | 'needs_approval'
    | 'disk_low'
    | 'offline'
    | 'recovery'
    | 'info'
  dedupKey: string
  title: string
  detail: string
  actionLabel: string | null
  actionTarget: { screen: AppScreen; profileId?: string; jobId?: string; tab?: string } | null
  isOpen: boolean
  createdAtUtc: number
}

export interface ProfileProtectionState {
  reasons: string[]
  keepAwake: boolean
  hasDirtyPrompt: boolean
  hasActiveLogin: boolean
  hasActiveUpload: boolean
  hasActiveDownload: boolean
  hasOpenPreview: boolean
  hasPendingApproval: boolean
  hasUncertainSend: boolean
  hasPageDependentJob: boolean
}

export type PageLifecycleState = 'sleeping' | 'loading' | 'active' | 'crashed'

export interface ProfileRuntimeStatus {
  pageState: PageLifecycleState
  checking: boolean
  keepAwake: boolean
  currentUrl: string
  canGoBack: boolean
  canGoForward: boolean
  protection: ProfileProtectionState
}

export type RuntimeMap = Record<string, ProfileRuntimeStatus>

export interface ResetEstimate {
  estimatedAtUtc: number
  sampleCount: number
  lastObservedAtUtc: number
  timeZone: string
  periodRule: string
}

export type ResetDisplayKind = 'official' | 'official_passed_awaiting' | 'estimate' | 'estimate_passed' | 'unknown'

export interface ResetDisplayInfo {
  kind: ResetDisplayKind
  targetUtc: number | null
  countdownMs: number
  sampleCount?: number
  lastObservedAtUtc?: number
  timeZone?: string | null
}

export interface QuotaDisplayInfo {
  status: QuotaStatus
  remainingPct: number | null
  usedValue: number | null
  capacityValue: number | null
  unit: string | null
  source: QuotaSource | null
  observedAtUtc: number | null
  validUntilUtc: number | null
  isExpired: boolean
  isStale: boolean
  conflict: boolean
  reset: ResetDisplayInfo
}

export interface ProfileComputedStatus {
  profileId: string
  isReady: boolean
  isVideoLimit: boolean
  isLimit: boolean
  isLoginRequired: boolean
  isWorking: boolean
  isChecking: boolean
  isSleeping: boolean
  needsReview: boolean
  needsAction: boolean
  generalQuota: QuotaDisplayInfo
  videoQuota: QuotaDisplayInfo
}

export interface DashboardCounts {
  total: number
  ready: number
  videoLimit: number
  limit: number
  loginRequired: number
  working: number
  needsReview: number
}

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
  report: Array<{ legacyId: string; alias: string; status: 'imported' | 'skipped_duplicate' | 'skipped_conflict' | 'skipped_limit'; note: string }>
}

export type StatsGranularity = 'daily' | 'weekly' | 'monthly'

export interface StatsQuery {
  profileId: string | null
  quotaType: QuotaType
  granularity: StatsGranularity
}

export interface StatsRow {
  periodKey: string
  periodLabel: string
  timeZone: string
  coverageText: string
  isPartial: boolean
  usageDisplay: string
  usagePct: number | null
  pointsDropped: number | null
  sourceLabel: string
  limitCount: number
  lastRecoveredAtUtc: number | null
  note: string | null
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

export interface RecordObservationInput {
  profileId: string
  quotaType: QuotaType
  status: QuotaStatus
  remainingPct?: number | null
  usedValue?: number | null
  capacityValue?: number | null
  unit?: string | null
  periodRule?: string | null
  planName?: string | null
  officialResetAtUtc?: number | null
  timeZone?: string | null
  source: QuotaSource
  sampleQuality?: SampleQuality
  isSharedSchedule?: boolean
  scheduleGroup?: string | null
  validUntilUtc?: number | null
  conflict?: boolean
}

export interface StartJobInput {
  attemptId: string
  profileId: string
  title: string
  promptSummary: string
  needsPage: boolean
  serverIndependent: boolean
}

export interface SaveDraftInput {
  id?: string
  profileId: string
  title: string
  content: string
  attachmentMediaIds: string[]
  sourceContextInfo?: string | null
}

export interface ContextContinuationItem {
  id: string
  priority: 1 | 2 | 3
  label: string
  kind: 'instruction' | 'constraint' | 'recent_turn' | 'media_ref' | 'summary'
  sizeChars: number
  required: boolean
  included: boolean
  omissionReason?: string
}

export interface ContextContinuationPreview {
  sourceProfileId: string
  targetProfileId: string
  sourceDraftId: string | null
  items: ContextContinuationItem[]
  omittedItems: ContextContinuationItem[]
  assembledText: string
  totalChars: number
  maxChars: number
}

export interface RecoveryInfo {
  dbCorrupted: boolean
  corruptReason: string | null
  hadUncleanShutdown: boolean
  uncertainJobsCount: number
  interruptedDownloadsCount: number
  loginRequiredCount: number
  lastVerifiedBackup: BackupRecord | null
}

export interface StorageInfo {
  dataRoot: string
  dbPath: string
  mediaDir: string
  backupsDir: string
  logsDir: string
  diskFreeBytes: number | null
  diskWarnBytes: number
  diskRecoverBytes: number
}

export interface WorkspaceSnapshot {
  appVersion: string
  isPreviewRelease: boolean
  settings: AppSettings
  profiles: ProfileRecord[]
  observations: QuotaObservation[]
  transitions: LimitTransition[]
  jobs: VideoJob[]
  drafts: AppDraft[]
  media: MediaItem[]
  activities: ActivityEvent[]
  backups: BackupRecord[]
  runtime: RuntimeMap
  metrics: ResourceMetrics
  capabilities: CapabilityRecord[]
  recovery: RecoveryInfo
  storage: StorageInfo
}

export type NavigateAction = 'back' | 'forward' | 'reload' | 'hard-reload' | 'home'

export type UiCommand =
  | { type: 'navigate'; screen: AppScreen; profileId?: string; focusTab?: string; jobId?: string }
  | { type: 'open-profile-modal'; mode: 'create' }
  | { type: 'open-profile-modal'; mode: 'edit'; profileId: string }
  | { type: 'open-delete-profile'; profileId: string }
  | { type: 'open-record-observation'; profileId: string; quotaType: QuotaType }
  | { type: 'open-exit-confirm'; risks: ExitRiskItem[] }
  | { type: 'open-reload-confirm'; profileId: string; action: NavigateAction; reasons: string[] }
  | { type: 'toast'; message: string; tone: 'info' | 'success' | 'error' }
  | { type: 'shortcut-search' }
  | { type: 'shortcut-cycle-profile'; direction: 1 | -1 }
  | { type: 'page-deferred'; profileId: string; reason: string }

export interface OpenProfileResult {
  opened: boolean
  deferred: boolean
  reason?: string
}

export interface DiagnosticPreview {
  lines: string[]
  fileCount: number
  path: string
}

/** Kontrak API aman untuk Renderer melalui contextBridge (`window.akunMuse`). */
export interface AkunMuseAPI {
  workspace: {
    getSnapshot: () => Promise<WorkspaceSnapshot>
    updateSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>
    getStats: (query: StatsQuery) => Promise<StatsRow[]>
    openFolder: (kind: 'data' | 'media' | 'backups' | 'logs' | 'file', targetPath?: string) => Promise<void>
    checkForUpdates: () => Promise<{ available: boolean; currentVersion: string; message: string }>
    refreshRecovery: () => Promise<RecoveryInfo>
  }
  profiles: {
    create: (input: CreateProfileInput) => Promise<ProfileRecord>
    update: (id: string, patch: ProfileUpdatePatch) => Promise<ProfileRecord>
    logout: (id: string) => Promise<void>
    setAuthState: (id: string, state: AuthState) => Promise<void>
    delete: (id: string, opts: { deleteMedia: boolean; deleteHistory: boolean }) => Promise<{ ok: boolean; blockedReasons?: string[] }>
    clearCacheOnly: (id: string) => Promise<void>
    showContextMenu: (id: string) => Promise<void>
  }
  quota: {
    recordObservation: (input: RecordObservationInput) => Promise<QuotaObservation>
    getProfileObservations: (profileId: string) => Promise<{ observations: QuotaObservation[]; transitions: LimitTransition[] }>
  }
  jobs: {
    startManaged: (input: StartJobInput) => Promise<{ ok: boolean; job?: VideoJob; blockedBy?: VideoJob; reason?: string }>
    updateStatus: (jobId: string, patch: { status: JobState; externalJobRef?: string | null; resultUrl?: string | null; failureReason?: string | null; serverIndependent?: boolean; needsPage?: boolean }) => Promise<VideoJob>
    closeAmbiguousAndPrepareNew: (jobId: string) => Promise<VideoJob>
    markDownloadState: (jobId: string, downloadState: DownloadState, mediaId?: string | null) => Promise<VideoJob>
  }
  drafts: {
    save: (input: SaveDraftInput) => Promise<AppDraft>
    delete: (id: string) => Promise<void>
    previewContext: (input: { sourceProfileId: string; targetProfileId: string; sourceDraftId: string | null; maxChars: number; extraText: string; requiredMediaIds: string[]; optionalMediaIds: string[] }) => Promise<ContextContinuationPreview>
  }
  media: {
    importFiles: (profileId: string | null) => Promise<{ imported: MediaItem[]; skipped: Array<{ name: string; reason: string }> }>
    relink: (mediaId: string) => Promise<MediaItem | null>
    delete: (mediaId: string) => Promise<void>
    copyPath: (mediaId: string) => Promise<string>
  }
  activities: {
    markResolved: (id: string) => Promise<void>
    clearClosed: () => Promise<void>
  }
  backup: {
    createManual: (opts: { includeMediaIds: string[]; passphrase?: string; label?: string }) => Promise<BackupRecord>
    restore: (backupId: string, opts: { passphrase?: string; profiles?: boolean; stats?: boolean; drafts?: boolean; settings?: boolean }) => Promise<{ ok: boolean; message: string }>
    exportEncryptedDialog: (opts: { includeMediaIds: string[]; passphrase: string }) => Promise<{ ok: boolean; filePath?: string; message: string }>
  }
  diagnostics: {
    previewLogs: () => Promise<DiagnosticPreview>
    exportLogs: () => Promise<{ ok: boolean; filePath?: string }>
  }
  view: {
    openProfile: (profileId: string, opts?: { targetUrl?: string }) => Promise<OpenProfileResult>
    hideActive: () => Promise<void>
    syncBounds: (bounds: ViewBounds | null) => Promise<void>
    setOverlayHidden: (hidden: boolean) => Promise<void>
    navigate: (action: NavigateAction, force?: boolean) => Promise<{ ok: boolean; needsConfirm?: boolean; reasons?: string[] }>
    setZoom: (zoomFactor: number) => Promise<void>
    setKeepAwake: (profileId: string, enabled: boolean) => Promise<void>
    setDirtyPrompt: (profileId: string, dirty: boolean) => Promise<void>
    hibernateIfSafe: (profileId: string) => Promise<{ released: boolean; reasons: string[] }>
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
  workspaceGetStats: 'workspace:get-stats',
  workspaceOpenFolder: 'workspace:open-folder',
  workspaceCheckUpdates: 'workspace:check-updates',
  workspaceRefreshRecovery: 'workspace:refresh-recovery',
  profilesCreate: 'profiles:create',
  profilesUpdate: 'profiles:update',
  profilesLogout: 'profiles:logout',
  profilesSetAuthState: 'profiles:set-auth-state',
  profilesDelete: 'profiles:delete',
  profilesClearCacheOnly: 'profiles:clear-cache-only',
  profilesShowContextMenu: 'profiles:show-context-menu',
  quotaRecord: 'quota:record',
  quotaGetProfile: 'quota:get-profile',
  jobsStartManaged: 'jobs:start-managed',
  jobsUpdateStatus: 'jobs:update-status',
  jobsCloseAmbiguous: 'jobs:close-ambiguous',
  jobsMarkDownload: 'jobs:mark-download',
  draftsSave: 'drafts:save',
  draftsDelete: 'drafts:delete',
  draftsPreviewContext: 'drafts:preview-context',
  mediaImportFiles: 'media:import-files',
  mediaRelink: 'media:relink',
  mediaDelete: 'media:delete',
  mediaCopyPath: 'media:copy-path',
  activitiesResolve: 'activities:resolve',
  activitiesClearClosed: 'activities:clear-closed',
  backupCreateManual: 'backup:create-manual',
  backupRestore: 'backup:restore',
  backupExportEncrypted: 'backup:export-encrypted',
  diagnosticsPreview: 'diagnostics:preview',
  diagnosticsExport: 'diagnostics:export',
  viewOpenProfile: 'view:open-profile',
  viewHideActive: 'view:hide-active',
  viewSyncBounds: 'view:sync-bounds',
  viewSetOverlayHidden: 'view:set-overlay-hidden',
  viewNavigate: 'view:navigate',
  viewSetZoom: 'view:set-zoom',
  viewSetKeepAwake: 'view:set-keep-awake',
  viewSetDirtyPrompt: 'view:set-dirty-prompt',
  viewHibernateIfSafe: 'view:hibernate-if-safe',
  windowConfirmExit: 'window:confirm-exit',
  eventSnapshotChanged: 'event:snapshot-changed',
  eventRuntimeUpdate: 'event:runtime-update',
  eventMetricsUpdate: 'event:metrics-update',
  eventUiCommand: 'event:ui-command'
} as const
