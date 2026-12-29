import { useMemo } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  LogOut,
  Pencil,
  Plus,
  Shield,
  Trash2
} from 'lucide-react'
import { computeProfileStatus, formatCountdown } from '../../../shared/quota-engine'
import type { QuotaDisplayInfo } from '../../../shared/types'
import { useAppStore } from '../store/useAppStore'
import { ProfileAvatar } from '../components/ProfileIcon'

const JOB_STATUS_LABELS: Record<string, string> = {
  draft: 'Draf',
  sending: 'Mengirim',
  processing: 'Diproses',
  needs_action: 'Perlu Tindakan',
  uncertain: 'Belum Pasti',
  completed: 'Selesai',
  rejected_or_failed: 'Gagal / Ditolak',
  closed_locally: 'Ditutup Lokal'
}

const DOWNLOAD_STATE_LABELS: Record<string, string> = {
  not_local: 'Belum lokal',
  downloading: 'Mengunduh',
  saved_local: 'Tersimpan lokal',
  interrupted: 'Terputus'
}

function fmtUtc(ts: number | null, tz?: string | null): string {
  if (!ts) return 'Belum diketahui'
  try {
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: tz || undefined,
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZoneName: 'short'
    }).format(new Date(ts))
  } catch {
    return new Date(ts).toLocaleString('id-ID')
  }
}

function QuotaCard({
  title,
  quota,
  onRecord,
  onOpenMuse
}: {
  title: string
  quota: QuotaDisplayInfo
  onRecord: () => void
  onOpenMuse: () => void
}): React.JSX.Element {
  const sourceLabel =
    quota.source === 'official'
      ? 'Resmi'
      : quota.source === 'manual_observation'
        ? 'Pengamatan manual'
        : quota.source === 'estimate'
          ? 'Perkiraan'
          : 'Belum diketahui'

  const resetText =
    quota.reset.kind === 'official' && quota.reset.targetUtc
      ? `${fmtUtc(quota.reset.targetUtc, quota.reset.timeZone)} (${formatCountdown(quota.reset.countdownMs)})`
      : quota.reset.kind === 'official_passed_awaiting'
        ? `${fmtUtc(quota.reset.targetUtc, quota.reset.timeZone)} — Jadwal reset terlewati · menunggu verifikasi`
        : quota.reset.kind === 'estimate' && quota.reset.targetUtc
          ? `Perkiraan ${fmtUtc(quota.reset.targetUtc, quota.reset.timeZone)} (${quota.reset.sampleCount} sampel)`
          : quota.reset.kind === 'estimate_passed'
            ? `PERKIRAAN RESET TERLEWATI (${fmtUtc(quota.reset.targetUtc, quota.reset.timeZone)})`
            : 'Waktu reset belum diketahui'

  return (
    <section className="rounded-2xl border p-4" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[14px] font-bold" style={{ color: 'var(--text)' }}>
          {title}
        </h2>
        <span
          className="rounded-full px-2.5 py-0.5 text-[10.5px] font-bold"
          style={
            quota.status === 'limit'
              ? { background: 'var(--danger-soft)', color: 'var(--danger)' }
              : quota.status === 'available' && !quota.isExpired
                ? { background: 'var(--online-soft)', color: 'var(--online)' }
                : { background: 'var(--surface-subtle)', color: 'var(--text-muted)' }
          }
        >
          {quota.status === 'limit'
            ? 'LIMIT'
            : quota.status === 'available'
              ? quota.isExpired
                ? 'DATA KEDALUWARSA'
                : 'TERSEDIA'
              : 'BELUM DIKETAHUI'}
        </span>
      </div>

      <div className="mt-3 text-[28px] font-bold tabular-nums" style={{ color: 'var(--text)' }}>
        {quota.remainingPct !== null ? `${quota.remainingPct}%` : 'Belum diketahui'}
      </div>
      {quota.usedValue !== null && quota.capacityValue !== null && (
        <div className="text-[12px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
          Terpakai {quota.usedValue} dari {quota.capacityValue} {quota.unit ?? ''}
        </div>
      )}

      <div className="mt-3 space-y-1.5 rounded-xl border p-3 text-[12px]" style={{ background: 'var(--sidebar)', borderColor: 'var(--border)' }}>
        <div className="flex items-start gap-2">
          <Clock size={13} className="mt-0.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
          <span>{resetText}</span>
        </div>
        <div style={{ color: 'var(--text-muted)' }}>
          Sumber: <strong style={{ color: 'var(--text)' }}>{sourceLabel}</strong>
        </div>
        <div style={{ color: 'var(--text-muted)' }}>
          Terakhir diamati: <strong style={{ color: 'var(--text)' }}>{fmtUtc(quota.observedAtUtc)}</strong>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onOpenMuse}
          className="flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12px] font-semibold hover:bg-[var(--card-hover)]"
          style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
        >
          Lihat di Muse <ArrowRight size={12} />
        </button>
        <button
          type="button"
          onClick={onRecord}
          className="flex h-8 items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold"
          style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
        >
          <Plus size={12} /> Catat Pengamatan
        </button>
      </div>
    </section>
  )
}

export function ProfileDetailView(): React.JSX.Element {
  const snap = useAppStore((s) => s.snap)
  const selectedProfileId = useAppStore((s) => s.selectedProfileId)
  const navigate = useAppStore((s) => s.navigate)
  const setModal = useAppStore((s) => s.setModal)
  const showToast = useAppStore((s) => s.showToast)

  const profile = snap.profiles.find((p) => p.id === selectedProfileId)
  const computed = useMemo(() => {
    if (!profile) return null
    return computeProfileStatus(profile, snap.observations, snap.jobs, snap.runtime[profile.id], snap.transitions, {
      nowUtc: Date.now(),
      online: snap.metrics.online
    })
  }, [profile, snap.observations, snap.jobs, snap.runtime, snap.transitions, snap.metrics.online])

  if (!profile || !computed) {
    return (
      <div className="p-6">
        <button
          type="button"
          onClick={() => void navigate('dashboard')}
          className="flex items-center gap-1.5 text-[13px] font-semibold"
          style={{ color: 'var(--accent)' }}
        >
          <ArrowLeft size={14} /> Kembali ke Dashboard
        </button>
      </div>
    )
  }

  const rt = snap.runtime[profile.id]
  const profileJobs = snap.jobs.filter((j) => j.profileId === profile.id)

  const logout = async (): Promise<void> => {
    await window.akunMuse.profiles.logout(profile.id)
    showToast(`Sesi “${profile.alias}” telah dikeluarkan. Media dan histori tetap aman.`, 'info')
  }

  const markAuthenticated = async (): Promise<void> => {
    await window.akunMuse.profiles.setAuthState(profile.id, 'authenticated')
    showToast('Status login ditandai terautentikasi.', 'success')
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto px-5 py-4">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => void navigate('dashboard')}
            className="flex h-8 w-8 items-center justify-center rounded-full border hover:bg-[var(--card-hover)]"
            style={{ borderColor: 'var(--border)' }}
            aria-label="Kembali ke Dashboard"
          >
            <ArrowLeft size={15} />
          </button>
          <ProfileAvatar alias={profile.alias} color={profile.avatarColor} icon={profile.icon} size={42} />
          <div>
            <h1 className="text-[19px] font-bold" style={{ color: 'var(--text)' }}>
              {profile.alias}
            </h1>
            <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
              Terakhir digunakan: {fmtUtc(profile.lastUsedAtUtc)} · Autentikasi:{' '}
              <strong>{profile.authState === 'authenticated' ? 'Masuk' : profile.authState === 'login_required' ? 'Perlu Login' : 'Belum diketahui'}</strong>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => void navigate('muse', { profileId: profile.id })}
            className="btn-primary flex h-8.5 items-center gap-1.5 rounded-full px-4 text-[12.5px] font-semibold"
          >
            Buka Muse <ArrowRight size={13} />
          </button>
          <button
            type="button"
            onClick={() => void markAuthenticated()}
            className="flex h-8.5 items-center gap-1.5 rounded-full border px-3 text-[12px] font-medium hover:bg-[var(--card-hover)]"
            style={{ borderColor: 'var(--border)' }}
          >
            Tandai Sudah Login
          </button>
          <button
            type="button"
            onClick={() => setModal({ type: 'profile', mode: 'edit', profileId: profile.id })}
            className="flex h-8.5 items-center gap-1.5 rounded-full border px-3 text-[12px] font-medium hover:bg-[var(--card-hover)]"
            style={{ borderColor: 'var(--border)' }}
          >
            <Pencil size={13} /> Edit
          </button>
          <button
            type="button"
            onClick={() => void logout()}
            className="flex h-8.5 items-center gap-1.5 rounded-full border px-3 text-[12px] font-medium hover:bg-[var(--card-hover)]"
            style={{ borderColor: 'var(--border)' }}
          >
            <LogOut size={13} /> Keluar
          </button>
          <button
            type="button"
            onClick={() => setModal({ type: 'delete-profile', profileId: profile.id })}
            className="flex h-8.5 items-center gap-1.5 rounded-full border px-3 text-[12px] font-medium hover:bg-[var(--danger-soft)]"
            style={{ borderColor: 'var(--danger)', color: 'var(--danger)' }}
          >
            <Trash2 size={13} /> Hapus
          </button>
        </div>
      </div>

      {/* Proteksi Halaman (HB-01) */}
      {rt && rt.protection.reasons.length > 0 && (
        <div
          className="mb-4 flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-[12px]"
          style={{ background: 'var(--accent-soft)', borderColor: 'var(--card-active-border)', color: 'var(--accent)' }}
        >
          <Shield size={15} className="shrink-0" />
          <span>
            <strong>Halaman sedang dilindungi dari hibernasi:</strong> {rt.protection.reasons.join(', ')}.
          </span>
        </div>
      )}

      {/* Kuota Umum vs Kuota Video (terpisah sesuai DS-01 & KU-01) */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <QuotaCard
          title="Kuota Umum"
          quota={computed.generalQuota}
          onRecord={() => setModal({ type: 'record-observation', profileId: profile.id, quotaType: 'general' })}
          onOpenMuse={() => void navigate('muse', { profileId: profile.id })}
        />
        <QuotaCard
          title="Kuota Video & Reset Video"
          quota={computed.videoQuota}
          onRecord={() => setModal({ type: 'record-observation', profileId: profile.id, quotaType: 'video' })}
          onOpenMuse={() => void navigate('muse', { profileId: profile.id })}
        />
      </div>

      {/* Riwayat pekerjaan profil */}
      <section className="mt-4 rounded-2xl border p-4" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
        <div className="mb-2.5 flex items-center justify-between">
          <h2 className="text-[14px] font-bold">Pekerjaan Profil Ini</h2>
          <button
            type="button"
            onClick={() => setModal({ type: 'start-job', profileId: profile.id })}
            className="flex h-7.5 items-center gap-1 rounded-full px-3 text-[11.5px] font-semibold"
            style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            <Plus size={12} /> Catat Giliran Video
          </button>
        </div>
        {profileJobs.length === 0 ? (
          <p className="text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
            Belum ada pekerjaan tercatat untuk profil ini.
          </p>
        ) : (
          <div className="space-y-2">
            {profileJobs.map((job) => (
              <div
                key={job.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-[12px]"
                style={{ background: 'var(--sidebar)', borderColor: 'var(--border)' }}
              >
                <div className="min-w-0">
                  <div className="font-semibold">{job.title}</div>
                  <div style={{ color: 'var(--text-muted)' }}>
                    Status: <strong>{JOB_STATUS_LABELS[job.status] ?? job.status}</strong> · Unduhan:{' '}
                    {DOWNLOAD_STATE_LABELS[job.downloadState] ?? job.downloadState}
                    {job.duplicateWarning && ' · Potensi duplikasi'}
                  </div>
                </div>
                {job.status === 'uncertain' && (
                  <button
                    type="button"
                    onClick={() => setModal({ type: 'ambiguous-job', jobId: job.id })}
                    className="rounded-full px-3 py-1 text-[11px] font-semibold text-white"
                    style={{ background: 'var(--warn)' }}
                  >
                    Tinjau
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
