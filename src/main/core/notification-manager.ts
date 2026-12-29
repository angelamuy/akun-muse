import type { ActivityEvent } from '../../shared/types'
import type { AppDatabase } from '../db/database'

export interface NotifyRequest {
  profileId: string | null
  eventType: ActivityEvent['eventType']
  dedupKey: string
  /** Judul aman untuk notifikasi Windows (tanpa prompt, jawaban, atau nama file). */
  windowsTitle: string
  /** Ringkasan aman untuk notifikasi Windows (tanpa konten privat). */
  windowsBody: string
  /** Detail lebih lengkap hanya untuk pusat aktivitas di dalam aplikasi. */
  inAppDetail: string
  actionLabel: string | null
  actionTarget: ActivityEvent['actionTarget']
}

export interface NotificationDeps {
  db: AppDatabase
  isWindowsNotifEnabled: () => boolean
  showSystemNotification: (opts: { title: string; body: string; onClick: () => void }) => void
  onNavigate: (target: NonNullable<ActivityEvent['actionTarget']>) => void
  onActivityAdded: () => void
}

/**
 * NT-01 & NT-02: Notifikasi deduplikasi lintas restart per (dedupKey, channel).
 * Konten privat (prompt, jawaban, nama berkas) tidak pernah dikirim ke notifikasi sistem Windows.
 */
export class NotificationManager {
  private readonly deps: NotificationDeps

  constructor(deps: NotificationDeps) {
    this.deps = deps
  }

  notify(req: NotifyRequest): { inAppSent: boolean; windowsSent: boolean } {
    let inAppSent = false
    let windowsSent = false

    if (!this.deps.db.hasNotifSent(req.dedupKey, 'in_app')) {
      this.deps.db.addActivity({
        profileId: req.profileId,
        eventType: req.eventType,
        dedupKey: req.dedupKey,
        title: req.windowsTitle,
        detail: req.inAppDetail,
        actionLabel: req.actionLabel,
        actionTarget: req.actionTarget,
        isOpen: true
      })
      this.deps.db.markNotifSent(req.dedupKey, 'in_app')
      this.deps.onActivityAdded()
      inAppSent = true
    }

    if (this.deps.isWindowsNotifEnabled() && !this.deps.db.hasNotifSent(req.dedupKey, 'windows')) {
      try {
        this.deps.showSystemNotification({
          title: req.windowsTitle,
          body: req.windowsBody,
          onClick: () => {
            if (req.profileId && !this.deps.db.getProfile(req.profileId)) {
              this.deps.onNavigate({ screen: 'activity' })
              return
            }
            if (req.actionTarget) this.deps.onNavigate(req.actionTarget)
            else this.deps.onNavigate({ screen: 'activity' })
          }
        })
        this.deps.db.markNotifSent(req.dedupKey, 'windows')
        windowsSent = true
      } catch {
        // Notifikasi Windows ditahan/tidak tersedia -> tetap ada di pusat aktivitas aplikasi
      }
    }

    return { inAppSent, windowsSent }
  }
}
