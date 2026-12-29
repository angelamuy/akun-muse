import { useState } from 'react'
import {
  ArrowRight,
  FolderArchive,
  FolderOpen,
  GripVertical,
  LogOut,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  Users,
  Video
} from 'lucide-react'
import { formatRemainingMs } from '../../../shared/constants'
import { computeAccountAvailability } from '../../../shared/workflow-compiler'
import { ProfileAvatar } from '../components/ProfileIcon'
import { useAppStore } from '../store/useAppStore'

type ManageTab = 'accounts' | 'history' | 'settings'

/**
 * Halaman ringkas "Akun & Paket" bergaya Operate mode (v3.3.0):
 * Underline tabs + grup daftar hairline `divide-y` (tanpa kartu melayang atau grid KPI).
 */
export function ManageView(): React.JSX.Element {
  const snap = useAppStore((s) => s.snap)
  const navigate = useAppStore((s) => s.navigate)
  const setModal = useAppStore((s) => s.setModal)
  const updateSettings = useAppStore((s) => s.updateSettings)
  const showToast = useAppStore((s) => s.showToast)

  const [tab, setTab] = useState<ManageTab>('accounts')
  const nowUtc = Date.now()
  const videoOutputs = snap.media.filter((m) => m.mediaKind === 'video' && m.assetKind === 'output')

  const setCooldown = async (profileId: string, hours: number | null): Promise<void> => {
    const until = hours ? Date.now() + hours * 3600_000 : null
    await window.akunMuse.profiles.setCooldown(profileId, until, hours ? `Limit (${hours} jam)` : null)
    showToast(hours ? `Cooldown diatur ${hours} jam.` : 'Akun kembali Siap.', 'success')
  }

  const pickMediaFolder = async (): Promise<void> => {
    const picked = await window.akunMuse.workspace.pickMediaFolder()
    if (picked) showToast(`Folder penyimpanan diubah ke ${picked}`, 'success')
  }

  const createBackupNow = async (): Promise<void> => {
    try {
      await window.akunMuse.backup.createManual({ includeMediaIds: [], label: 'manual' })
      showToast('Cadangan database berhasil dibuat.', 'success')
    } catch {
      showToast('Gagal membuat cadangan.', 'error')
    }
  }

  const tabs: Array<{ id: ManageTab; label: string }> = [
    { id: 'accounts', label: 'Akun Muse' },
    { id: 'history', label: 'Riwayat ZIP & Video' },
    { id: 'settings', label: 'Pengaturan' }
  ]

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-6 py-6">
      <div className="mx-auto flex max-w-4xl flex-col gap-5">
        <header
          className="flex flex-wrap items-center justify-between gap-3 border-b"
          style={{ borderColor: 'var(--border)' }}
        >
          <div role="tablist" aria-label="Kategori pengelolaan" className="flex items-center gap-5">
            {tabs.map((item) => {
              const active = tab === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(item.id)}
                  className="-mb-px border-b-2 pb-2.5 text-[13px] font-medium"
                  style={{
                    borderColor: active ? 'var(--text)' : 'transparent',
                    color: active ? 'var(--text)' : 'var(--text-muted)'
                  }}
                >
                  {item.label}
                </button>
              )
            })}
          </div>
          {tab === 'accounts' && (
            <button
              type="button"
              onClick={() => setModal({ type: 'profile', mode: 'create' })}
              className="btn-primary mb-2 flex h-8 items-center gap-1.5 rounded-lg px-3 text-[12px] font-semibold"
            >
              <Plus size={14} /> Tambah Akun
            </button>
          )}
        </header>

        {/* Tab 1: Akun Muse */}
        {tab === 'accounts' && (
          <div>
            {snap.profiles.length === 0 ? (
              <div
                className="flex flex-col items-center gap-2 rounded-xl border p-10 text-center"
                style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}
              >
                <Users size={24} />
                <p className="text-[13px] font-medium" style={{ color: 'var(--text)' }}>
                  Belum ada akun Muse
                </p>
                <p className="text-[12px]">Tambahkan akun untuk mulai membuka muse.ai dengan sesi terisolasi.</p>
              </div>
            ) : (
              <div
                className="divide-y overflow-hidden rounded-xl border"
                style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
              >
                {snap.profiles.map((p) => {
                  const rt = snap.runtime[p.id]
                  const avail = computeAccountAvailability(p, rt, nowUtc)
                  const badgeColor =
                    avail.state === 'login_required'
                      ? 'var(--danger)'
                      : avail.state === 'cooldown'
                        ? 'var(--warn)'
                        : avail.state === 'rendering'
                          ? 'var(--accent)'
                          : 'var(--online)'
                  const badgeBg =
                    avail.state === 'login_required'
                      ? 'var(--danger-soft)'
                      : avail.state === 'cooldown'
                        ? 'var(--warn-soft)'
                        : avail.state === 'rendering'
                          ? 'var(--accent-soft)'
                          : 'var(--online-soft)'
                  const badgeText =
                    avail.state === 'login_required'
                      ? 'Perlu Login'
                      : avail.state === 'cooldown'
                        ? `Cooldown ${formatRemainingMs(avail.cooldownRemainingMs)}`
                        : avail.state === 'rendering'
                          ? 'Dikerjakan'
                          : 'Siap'

                  return (
                    <div
                      key={p.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <ProfileAvatar alias={p.alias} color={p.avatarColor} icon={p.icon} size={34} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-[13px] font-semibold">{p.alias}</span>
                            <span
                              className="rounded-md px-1.5 py-0.5 text-[10.5px] font-medium"
                              style={{ background: badgeBg, color: badgeColor }}
                            >
                              {badgeText}
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1">
                            {[1, 3, 6].map((h) => (
                              <button
                                key={h}
                                type="button"
                                onClick={() => void setCooldown(p.id, h)}
                                className="chip rounded-md px-2 py-0.5 text-[10.5px] font-medium"
                              >
                                +{h}j
                              </button>
                            ))}
                            {avail.state === 'cooldown' && (
                              <button
                                type="button"
                                onClick={() => void setCooldown(p.id, null)}
                                className="chip rounded-md px-2 py-0.5 text-[10.5px] font-medium"
                                style={{ color: 'var(--online)' }}
                              >
                                Reset
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void navigate('muse', { profileId: p.id })}
                          className="btn-primary flex h-8 items-center gap-1.5 rounded-lg px-3 text-[12px] font-semibold"
                        >
                          Buka Muse <ArrowRight size={13} />
                        </button>
                        <button
                          type="button"
                          title="Edit akun"
                          aria-label={`Edit ${p.alias}`}
                          onClick={() => setModal({ type: 'profile', mode: 'edit', profileId: p.id })}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border hover:bg-[var(--card-hover)]"
                          style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          type="button"
                          title="Bersihkan cache saja (sesi login tetap aman)"
                          onClick={() =>
                            void window.akunMuse.profiles
                              .clearCacheOnly(p.id)
                              .then(() => showToast(`Cache “${p.alias}” dibersihkan.`, 'success'))
                          }
                          className="flex h-8 items-center rounded-lg border px-2.5 text-[11.5px] font-medium hover:bg-[var(--card-hover)]"
                          style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
                        >
                          Cache
                        </button>
                        <button
                          type="button"
                          title="Logout akun"
                          aria-label={`Logout ${p.alias}`}
                          onClick={() =>
                            void window.akunMuse.profiles
                              .logout(p.id)
                              .then(() => showToast(`“${p.alias}” telah logout.`, 'info'))
                          }
                          className="flex h-8 w-8 items-center justify-center rounded-lg border hover:bg-[var(--card-hover)]"
                          style={{ borderColor: 'var(--border)', color: 'var(--warn)' }}
                        >
                          <LogOut size={13} />
                        </button>
                        <button
                          type="button"
                          title="Hapus akun"
                          aria-label={`Hapus ${p.alias}`}
                          onClick={() => setModal({ type: 'delete-profile', profileId: p.id })}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border hover:bg-[var(--danger-soft)]"
                          style={{ borderColor: 'var(--border)', color: 'var(--danger)' }}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Riwayat ZIP & Video */}
        {tab === 'history' && (
          <div className="space-y-6">
            <section className="space-y-2.5">
              <h2 className="text-[12.5px] font-semibold">Arsip Paket ZIP</h2>
              {snap.packages.length === 0 ? (
                <div
                  className="rounded-xl border p-6 text-center text-[12.5px]"
                  style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}
                >
                  Belum ada file ZIP. Paket otomatis muncul di sini saat Anda menekan Buat ZIP &amp; Buka di Muse.
                </div>
              ) : (
                <div
                  className="divide-y overflow-hidden rounded-xl border"
                  style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
                >
                  {snap.packages.map((pkg) => (
                    <div
                      key={pkg.id}
                      draggable={Boolean(pkg.existsOnDisk)}
                      onDragStart={(e) => {
                        if (!pkg.existsOnDisk) return
                        e.preventDefault()
                        window.akunMuse.workflow.startDragZip(pkg.id)
                      }}
                      className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 ${
                        pkg.existsOnDisk ? 'cursor-grab active:cursor-grabbing hover:bg-[var(--card-hover)]' : 'opacity-60'
                      }`}
                      style={{ borderColor: 'var(--border)' }}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <GripVertical size={14} className="shrink-0" style={{ color: 'var(--text-muted)' }} />
                        <FolderArchive size={16} className="shrink-0" style={{ color: 'var(--text-muted)' }} />
                        <div className="min-w-0">
                          <div className="truncate text-[13px] font-semibold">{pkg.zipName}</div>
                          <div className="text-[11.5px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                            {pkg.projectTitle} ({(pkg.zipSizeBytes / 1024).toFixed(1)} KB, {pkg.assetCount} bahan)
                            {!pkg.existsOnDisk ? ' - File hilang' : ''}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            void window.akunMuse.workflow.launchPackageInMuse({
                              projectId: pkg.projectId,
                              autoInject: false
                            })
                          }
                          className="btn-primary flex h-8 items-center gap-1 rounded-lg px-3 text-[11.5px] font-semibold"
                        >
                          Buka di Muse
                        </button>
                        <button
                          type="button"
                          title="Tampilkan di Explorer"
                          aria-label={`Tampilkan ${pkg.zipName} di Explorer`}
                          onClick={() => void window.akunMuse.workflow.revealPackageZip(pkg.id)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border hover:bg-[var(--card-hover)]"
                          style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
                        >
                          <FolderOpen size={13} />
                        </button>
                        <button
                          type="button"
                          title="Hapus ZIP"
                          aria-label={`Hapus ${pkg.zipName}`}
                          onClick={() =>
                            void window.akunMuse.workflow
                              .deletePackage(pkg.id)
                              .then(() => showToast('Paket ZIP dihapus.', 'info'))
                          }
                          className="flex h-8 w-8 items-center justify-center rounded-lg border hover:bg-[var(--danger-soft)]"
                          style={{ borderColor: 'var(--border)', color: 'var(--danger)' }}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="space-y-2.5">
              <h2 className="flex items-center gap-1.5 text-[12.5px] font-semibold">
                <Video size={14} style={{ color: 'var(--text-muted)' }} /> Video Tersimpan
              </h2>
              {videoOutputs.length === 0 ? (
                <div
                  className="rounded-xl border p-6 text-center text-[12.5px]"
                  style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}
                >
                  Belum ada video lokal. Video yang Anda unduh dari Muse akan tersimpan otomatis di sini.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {videoOutputs.map((m) => (
                    <div
                      key={m.id}
                      className="overflow-hidden rounded-xl border"
                      style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
                    >
                      <video
                        controls
                        preload="metadata"
                        src={m.vaultUrl}
                        className="aspect-video w-full bg-black object-contain"
                      />
                      <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                        <span className="min-w-0 truncate text-[12.5px] font-medium">{m.originalName}</span>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            aria-label={`Buka lokasi ${m.originalName}`}
                            onClick={() => void window.akunMuse.workspace.revealFile(m.id)}
                            className="flex h-7 w-7 items-center justify-center rounded-lg border hover:bg-[var(--card-hover)]"
                            style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
                          >
                            <FolderOpen size={12} />
                          </button>
                          <button
                            type="button"
                            aria-label={`Hapus ${m.originalName}`}
                            onClick={() => void window.akunMuse.media.delete(m.id)}
                            className="flex h-7 w-7 items-center justify-center rounded-lg border hover:bg-[var(--danger-soft)]"
                            style={{ borderColor: 'var(--border)', color: 'var(--danger)' }}
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* Tab 3: Pengaturan */}
        {tab === 'settings' && (
          <div
            className="divide-y overflow-hidden rounded-xl border"
            style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            {/* Tema */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5" style={{ borderColor: 'var(--border)' }}>
              <div>
                <div className="text-[13px] font-semibold">Tema Tampilan</div>
                <div className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                  Pilih tema gelap, terang, atau mengikuti Windows.
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                {(['dark', 'light', 'system'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => void updateSettings({ theme: mode })}
                    className={`chip rounded-lg px-3 py-1.5 text-[12px] font-medium ${
                      snap.settings.theme === mode ? 'chip-active font-semibold' : ''
                    }`}
                  >
                    {mode === 'dark' ? 'Gelap' : mode === 'light' ? 'Terang' : 'Sistem'}
                  </button>
                ))}
              </div>
            </div>

            {/* Mode Hemat */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5" style={{ borderColor: 'var(--border)' }}>
              <div>
                <div className="text-[13px] font-semibold">Mode Hemat</div>
                <div className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                  Matikan transisi ringan agar lebih responsif di laptop hemat daya.
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  void updateSettings({
                    performanceMode: snap.settings.performanceMode === 'eco' ? 'balanced' : 'eco'
                  })
                }
                className={`chip rounded-lg px-3 py-1.5 text-[12px] font-medium ${
                  snap.settings.performanceMode === 'eco' ? 'chip-active font-semibold' : ''
                }`}
              >
                {snap.settings.performanceMode === 'eco' ? 'Aktif (Hemat)' : 'Seimbang'}
              </button>
            </div>

            {/* Performa Sistem (1 baris rapi) */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5" style={{ borderColor: 'var(--border)' }}>
              <div>
                <div className="text-[13px] font-semibold">Performa Sistem</div>
                <div className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                  Penggunaan memori dan prosesor saat ini.
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-[12px] tabular-nums">
                <span>
                  <span style={{ color: 'var(--text-muted)' }}>RAM Aplikasi </span>
                  <strong className="font-semibold">{snap.metrics.appRamMB} MB</strong>
                </span>
                <span>
                  <span style={{ color: 'var(--text-muted)' }}>RAM Kosong </span>
                  <strong className="font-semibold">{snap.metrics.systemFreeRamGiB.toFixed(1)} GiB</strong>
                </span>
                <span>
                  <span style={{ color: 'var(--text-muted)' }}>CPU </span>
                  <strong className="font-semibold">{snap.metrics.appCpuPct}%</strong>
                </span>
              </div>
            </div>

            {/* Folder Media */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5" style={{ borderColor: 'var(--border)' }}>
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-semibold">Folder Media &amp; Paket ZIP</div>
                <div className="truncate font-mono text-[11.5px]" style={{ color: 'var(--text-muted)' }} title={snap.storage.mediaDir}>
                  {snap.storage.mediaDir}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void window.akunMuse.workspace.openFolder('media')}
                  className="flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[12px] font-medium hover:bg-[var(--card-hover)]"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <FolderOpen size={13} /> Buka
                </button>
                <button
                  type="button"
                  onClick={() => void pickMediaFolder()}
                  className="flex h-8 items-center rounded-lg border px-2.5 text-[12px] font-medium hover:bg-[var(--card-hover)]"
                  style={{ borderColor: 'var(--border)' }}
                >
                  Ubah Folder
                </button>
              </div>
            </div>

            {/* Cadangan */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5" style={{ borderColor: 'var(--border)' }}>
              <div className="flex items-center gap-2.5">
                <ShieldCheck size={16} style={{ color: 'var(--online)' }} />
                <div>
                  <div className="text-[13px] font-semibold">Cadangan &amp; Pemulihan</div>
                  <div className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                    {snap.backups.length} cadangan lokal tersedia. Sesi login selalu tetap aman.
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void createBackupNow()}
                  className="flex h-8 items-center rounded-lg border px-3 text-[12px] font-medium hover:bg-[var(--card-hover)]"
                  style={{ borderColor: 'var(--border)' }}
                >
                  Buat Cadangan
                </button>
                <button
                  type="button"
                  onClick={() => setModal({ type: 'backup-restore' })}
                  className="btn-primary flex h-8 items-center rounded-lg px-3 text-[12px] font-semibold"
                >
                  Pulihkan
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
