import {
  ArrowRight,
  Clock,
  Download,
  FolderOpen,
  HardDrive,
  LogOut,
  Pencil,
  Plus,
  RefreshCw,
  Trash2
} from 'lucide-react'
import { COOLDOWN_PRESETS_MINUTES, formatRemainingMs, MAX_PROFILES } from '../../../shared/constants'
import { computeAccountAvailability } from '../../../shared/workflow-compiler'
import { useAppStore } from '../store/useAppStore'
import { ProfileAvatar } from '../components/ProfileIcon'

export function AccountsSystemView(): React.JSX.Element {
  const snap = useAppStore((s) => s.snap)
  const navigate = useAppStore((s) => s.navigate)
  const setModal = useAppStore((s) => s.setModal)
  const updateSettings = useAppStore((s) => s.updateSettings)
  const showToast = useAppStore((s) => s.showToast)

  const nowUtc = Date.now()
  const freeGB = snap.storage.diskFreeBytes !== null ? snap.storage.diskFreeBytes / 1_000_000_000 : null

  const createBackup = async (): Promise<void> => {
    try {
      await window.akunMuse.backup.createManual({ includeMediaIds: [], label: 'manual' })
      showToast('Cadangan lokal berhasil dibuat & diverifikasi.', 'success')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal membuat cadangan', 'error')
    }
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto px-5 py-4">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-[19px] font-bold tracking-tight">Akun &amp; Sistem</h1>
          <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
            Kelola akun Muse terisolasi ({snap.profiles.length}/{MAX_PROFILES}), cooldown limit, folder Galeri, dan cadangan.
          </p>
        </div>
        <button
          type="button"
          disabled={snap.profiles.length >= MAX_PROFILES}
          onClick={() => setModal({ type: 'profile', mode: 'create' })}
          className="btn-primary flex h-8.5 items-center gap-1.5 rounded-full px-4 text-[12.5px] font-semibold"
        >
          <Plus size={15} strokeWidth={2.4} /> Tambah Akun
        </button>
      </div>

      {/* Account Grid */}
      <div className="mb-5 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {snap.profiles.map((p) => {
          const rt = snap.runtime[p.id]
          const avail = computeAccountAvailability(p, rt, nowUtc)
          const badge =
            avail.state === 'login_required'
              ? { label: 'Perlu Login', color: 'var(--danger)', bg: 'var(--danger-soft)' }
              : avail.state === 'cooldown'
                ? { label: `Cooldown ${formatRemainingMs(avail.cooldownRemainingMs)}`, color: 'var(--warn)', bg: 'var(--warn-soft)' }
                : avail.state === 'rendering'
                  ? { label: 'Sedang Render', color: 'var(--accent)', bg: 'var(--accent-soft)' }
                  : { label: 'Siap', color: 'var(--online)', bg: 'var(--online-soft)' }

          return (
            <article key={p.id} className="studio-card flex flex-col gap-3 p-3.5">
              <div className="flex items-center gap-2.5">
                <ProfileAvatar alias={p.alias} color={p.avatarColor} icon={p.icon} size={38} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[14px] font-bold">{p.alias}</div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ background: badge.bg, color: badge.color }}>
                      {badge.label}
                    </span>
                    {avail.isLive && (
                      <span className="text-[10px] font-medium" style={{ color: 'var(--text-muted)' }}>
                        Halaman aktif
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Cooldown Quick Buttons */}
              <div className="flex flex-wrap items-center gap-1 text-[10.5px]">
                <Clock size={12} style={{ color: 'var(--text-muted)' }} />
                {COOLDOWN_PRESETS_MINUTES.slice(0, 3).map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() =>
                      void window.akunMuse.profiles.setCooldown(
                        p.id,
                        Date.now() + mins * 60_000,
                        `Limit (${mins / 60} jam)`
                      )
                    }
                    className="chip rounded-lg px-2 py-0.5 font-semibold"
                  >
                    +{mins / 60}j
                  </button>
                ))}
                {avail.state === 'cooldown' && (
                  <button
                    type="button"
                    onClick={() => void window.akunMuse.profiles.setCooldown(p.id, null, null)}
                    className="rounded-lg px-2 py-0.5 font-semibold"
                    style={{ background: 'var(--online-soft)', color: 'var(--online)' }}
                  >
                    Reset Siap
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void navigate('muse', { profileId: p.id })}
                  className="btn-primary flex h-8 flex-1 items-center justify-center gap-1 rounded-xl px-3 text-[12px] font-semibold"
                >
                  <span>Buka Muse</span>
                  <ArrowRight size={13} />
                </button>
                <button
                  type="button"
                  title="Edit"
                  onClick={() => setModal({ type: 'profile', mode: 'edit', profileId: p.id })}
                  className="flex h-8 w-8 items-center justify-center rounded-xl border hover:bg-[var(--card-hover)]"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <Pencil size={13} />
                </button>
                <button
                  type="button"
                  title="Bersihkan Cache Saja"
                  onClick={() =>
                    void window.akunMuse.profiles.clearCacheOnly(p.id).then(() => {
                      showToast(`Cache “${p.alias}” dibersihkan.`, 'success')
                    })
                  }
                  className="flex h-8 w-8 items-center justify-center rounded-xl border hover:bg-[var(--card-hover)]"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <RefreshCw size={13} />
                </button>
                <button
                  type="button"
                  title="Logout Sesi"
                  onClick={() =>
                    void window.akunMuse.profiles.logout(p.id).then(() => {
                      showToast(`Sesi “${p.alias}” dikeluarkan.`, 'info')
                    })
                  }
                  className="flex h-8 w-8 items-center justify-center rounded-xl border hover:bg-[var(--card-hover)]"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <LogOut size={13} />
                </button>
                <button
                  type="button"
                  title="Hapus Akun"
                  onClick={() => setModal({ type: 'delete-profile', profileId: p.id })}
                  className="flex h-8 w-8 items-center justify-center rounded-xl border hover:bg-[var(--danger-soft)]"
                  style={{ borderColor: 'var(--border)', color: 'var(--danger)' }}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </article>
          )
        })}
      </div>

      {/* System Settings Grid */}
      <div className="grid max-w-5xl grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="studio-card space-y-3 p-4">
          <h2 className="text-[14px] font-bold">Tampilan &amp; Performa</h2>
          <div className="grid grid-cols-3 gap-1.5">
            {(['dark', 'light', 'system'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => void updateSettings({ theme: mode })}
                className={`h-8.5 rounded-xl text-[12px] font-semibold ${snap.settings.theme === mode ? 'chip-active border' : 'chip'}`}
              >
                {mode === 'dark' ? 'Obsidian Gelap' : mode === 'light' ? 'Terang' : 'Sistem'}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {(['balanced', 'eco'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => void updateSettings({ performanceMode: mode })}
                className={`h-8.5 rounded-xl text-[12px] font-semibold ${snap.settings.performanceMode === mode ? 'chip-active border' : 'chip'}`}
              >
                {mode === 'balanced' ? 'Mode Seimbang' : 'Mode Hemat (No Anim)'}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
            <div className="rounded-xl border p-2" style={{ background: 'var(--sidebar)', borderColor: 'var(--border)' }}>
              <div style={{ color: 'var(--text-muted)' }}>RAM App</div>
              <div className="mt-0.5 text-[14px] font-bold tabular-nums">{snap.metrics.appRamMB} MB</div>
            </div>
            <div className="rounded-xl border p-2" style={{ background: 'var(--sidebar)', borderColor: 'var(--border)' }}>
              <div style={{ color: 'var(--text-muted)' }}>CPU App</div>
              <div className="mt-0.5 text-[14px] font-bold tabular-nums">{snap.metrics.appCpuPct}%</div>
            </div>
            <div className="rounded-xl border p-2" style={{ background: 'var(--sidebar)', borderColor: 'var(--border)' }}>
              <div style={{ color: 'var(--text-muted)' }}>RAM Bebas</div>
              <div className="mt-0.5 text-[14px] font-bold tabular-nums">{snap.metrics.systemFreeRamGiB} GiB</div>
            </div>
          </div>
        </section>

        <section className="studio-card space-y-3 p-4">
          <h2 className="text-[14px] font-bold">Penyimpanan &amp; Cadangan</h2>
          <div className="flex items-center gap-2 text-[12px]" style={{ color: 'var(--text-muted)' }}>
            <HardDrive size={14} />
            <span>
              Ruang bebas volume data:{' '}
              <strong style={{ color: 'var(--text)' }}>
                {freeGB !== null ? `${freeGB.toFixed(1)} GB` : 'N/A'}
              </strong>
            </span>
          </div>
          <div
            className="truncate rounded-lg px-2.5 py-1.5 font-mono text-[10.5px]"
            style={{ background: 'var(--sidebar)', color: 'var(--text-muted)' }}
            title={snap.storage.mediaDir}
          >
            {snap.storage.mediaDir}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void window.akunMuse.workspace.pickMediaFolder()}
              className="flex h-8 items-center gap-1.5 rounded-full border px-3 text-[11.5px] font-semibold hover:bg-[var(--card-hover)]"
              style={{ borderColor: 'var(--border)' }}
            >
              <FolderOpen size={13} /> Ubah Folder Galeri
            </button>
            <button
              type="button"
              onClick={() => void window.akunMuse.workspace.openFolder('data')}
              className="flex h-8 items-center gap-1.5 rounded-full border px-3 text-[11.5px] font-semibold hover:bg-[var(--card-hover)]"
              style={{ borderColor: 'var(--border)' }}
            >
              Buka Data Persisten
            </button>
          </div>
          <div className="flex flex-wrap gap-2 border-t pt-2.5" style={{ borderColor: 'var(--border)' }}>
            <button
              type="button"
              onClick={() => void createBackup()}
              className="btn-primary flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[11.5px] font-semibold"
            >
              <Download size={13} /> Buat Cadangan
            </button>
            <button
              type="button"
              onClick={() => setModal({ type: 'backup-restore' })}
              className="flex h-8 items-center gap-1.5 rounded-full border px-3.5 text-[11.5px] font-semibold hover:bg-[var(--card-hover)]"
              style={{ borderColor: 'var(--border)' }}
            >
              Pulihkan / Ekspor ({snap.backups.length})
            </button>
          </div>
          <p className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
            Akun Muse v{snap.appVersion} · Guided Workflow &amp; Paket ZIP — semua sesi login &amp; profil tetap tersimpan otomatis saat aplikasi diperbarui.
          </p>
        </section>
      </div>
    </div>
  )
}
