import { useState } from 'react'
import {
  Download,
  FolderOpen,
  HardDrive,
  RefreshCw,
  ShieldCheck
} from 'lucide-react'
import { t } from '../../../shared/i18n'
import type { DiagnosticPreview } from '../../../shared/types'
import { useAppStore } from '../store/useAppStore'

export function SettingsView(): React.JSX.Element {
  const snap = useAppStore((s) => s.snap)
  const updateSettings = useAppStore((s) => s.updateSettings)
  const setModal = useAppStore((s) => s.setModal)
  const showToast = useAppStore((s) => s.showToast)

  const [updateMsg, setUpdateMsg] = useState<string | null>(null)
  const [diagPreview, setDiagPreview] = useState<DiagnosticPreview | null>(null)
  const lang = snap.settings.language
  const freeGB = snap.storage.diskFreeBytes !== null ? snap.storage.diskFreeBytes / 1_000_000_000 : null

  const createManualBackup = async (): Promise<void> => {
    try {
      await window.akunMuse.backup.createManual({ includeMediaIds: [], label: 'manual' })
      showToast('Cadangan lokal berhasil dibuat & diverifikasi.', 'success')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal membuat cadangan', 'error')
    }
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto px-5 py-4">
      <div className="mb-4">
        <h1 className="text-[19px] font-bold tracking-tight">{t(lang, 'settingsTitle')}</h1>
        <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
          Preferensi antarmuka, performa sistem, penyimpanan, cadangan, dan status kemampuan K1–K6.
        </p>
      </div>

      <div className="grid max-w-5xl grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Bahasa & Tema */}
        <section className="rounded-2xl border p-4" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
          <h2 className="mb-3 text-[14px] font-bold">Tampilan &amp; Bahasa</h2>
          <div className="space-y-3">
            <div>
              <label className="mb-1.5 block text-[12px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                {t(lang, 'language')}
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {(['id', 'en'] as const).map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => void updateSettings({ language: code })}
                    className="h-9 rounded-full border text-[12.5px] font-semibold"
                    style={
                      snap.settings.language === code
                        ? { background: 'var(--accent-soft)', borderColor: 'var(--accent)', color: 'var(--accent)' }
                        : { borderColor: 'var(--border)', color: 'var(--text-muted)' }
                    }
                  >
                    {code === 'id' ? 'Bahasa Indonesia' : 'English'}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-[12px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                {t(lang, 'theme')}
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {(['system', 'light', 'dark'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => void updateSettings({ theme: mode })}
                    className="h-9 rounded-full border text-[12.5px] font-semibold"
                    style={
                      snap.settings.theme === mode
                        ? { background: 'var(--accent-soft)', borderColor: 'var(--accent)', color: 'var(--accent)' }
                        : { borderColor: 'var(--border)', color: 'var(--text-muted)' }
                    }
                  >
                    {mode === 'system' ? t(lang, 'themeSystem') : mode === 'light' ? t(lang, 'themeLight') : t(lang, 'themeDark')}
                  </button>
                ))}
              </div>
            </div>
            <label className="flex items-center justify-between gap-2 text-[12.5px]">
              <span>Notifikasi Windows (tanpa isi privat)</span>
              <input
                type="checkbox"
                checked={snap.settings.notificationsEnabled}
                onChange={(e) => void updateSettings({ notificationsEnabled: e.target.checked })}
                className="h-4 w-4 accent-[var(--accent)]"
              />
            </label>
          </div>
        </section>

        {/* Performa & Beban (UX-01, PF-01, PF-03) */}
        <section className="rounded-2xl border p-4" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
          <h2 className="mb-3 text-[14px] font-bold">{t(lang, 'performanceMode')}</h2>
          <div className="grid grid-cols-2 gap-1.5">
            {(['balanced', 'eco'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => void updateSettings({ performanceMode: mode })}
                className="h-9 rounded-full border text-[12.5px] font-semibold"
                style={
                  snap.settings.performanceMode === mode
                    ? { background: 'var(--accent-soft)', borderColor: 'var(--accent)', color: 'var(--accent)' }
                    : { borderColor: 'var(--border)', color: 'var(--text-muted)' }
                }
              >
                {mode === 'balanced' ? t(lang, 'modeBalanced') : t(lang, 'modeEco')}
              </button>
            ))}
          </div>
          <p className="mt-2 text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
            Mode Hemat mematikan animasi nonesensial dan meniadakan pemuatan halaman cadangan otomatis.
          </p>

          <div className="mt-3 grid grid-cols-3 gap-2 text-center text-[11.5px]">
            <div className="rounded-xl border p-2.5" style={{ background: 'var(--sidebar)', borderColor: 'var(--border)' }}>
              <div style={{ color: 'var(--text-muted)' }}>RAM Aplikasi</div>
              <div className="mt-0.5 text-[15px] font-bold tabular-nums">{snap.metrics.appRamMB} MB</div>
            </div>
            <div className="rounded-xl border p-2.5" style={{ background: 'var(--sidebar)', borderColor: 'var(--border)' }}>
              <div style={{ color: 'var(--text-muted)' }}>CPU Aplikasi</div>
              <div className="mt-0.5 text-[15px] font-bold tabular-nums">{snap.metrics.appCpuPct}%</div>
            </div>
            <div className="rounded-xl border p-2.5" style={{ background: 'var(--sidebar)', borderColor: 'var(--border)' }}>
              <div style={{ color: 'var(--text-muted)' }}>RAM Tersedia</div>
              <div className="mt-0.5 text-[15px] font-bold tabular-nums">{snap.metrics.systemFreeRamGiB} GiB</div>
            </div>
          </div>
        </section>

        {/* Penyimpanan (DT-01, MD-02) */}
        <section className="rounded-2xl border p-4" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
          <h2 className="mb-2 text-[14px] font-bold">Penyimpanan Lokal</h2>
          <div className="flex items-center gap-2 text-[12px]" style={{ color: 'var(--text-muted)' }}>
            <HardDrive size={14} />
            <span>
              Sisa ruang volume data:{' '}
              <strong style={{ color: snap.metrics.diskWarningActive ? 'var(--danger)' : 'var(--text)' }}>
                {freeGB !== null ? `${freeGB.toFixed(2)} GB` : 'Tidak tersedia'}
              </strong>{' '}
              (peringatan &lt; 15 GB, pulih ≥ 17 GB)
            </span>
          </div>
          <div className="mt-2 truncate rounded-lg px-2.5 py-1.5 font-mono text-[10.5px]" style={{ background: 'var(--sidebar)', color: 'var(--text-muted)' }} title={snap.storage.dataRoot}>
            {snap.storage.dataRoot}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void window.akunMuse.workspace.openFolder('media')}
              className="flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12px] font-semibold hover:bg-[var(--card-hover)]"
              style={{ borderColor: 'var(--border)' }}
            >
              <FolderOpen size={13} /> Buka folder hasil
            </button>
            <button
              type="button"
              onClick={() => void window.akunMuse.workspace.openFolder('data')}
              className="flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12px] font-semibold hover:bg-[var(--card-hover)]"
              style={{ borderColor: 'var(--border)' }}
            >
              Buka folder data
            </button>
          </div>
        </section>

        {/* Cadangan & Pemulihan (BK-01..03) */}
        <section className="rounded-2xl border p-4" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
          <h2 className="mb-2 text-[14px] font-bold">Cadangan &amp; Pemulihan</h2>
          <p className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
            Cadangan otomatis harian menyimpan 7 salinan terverifikasi terakhir. Sesi login &amp; kredensial tidak pernah dicadangkan.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void createManualBackup()}
              className="btn-primary flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-semibold"
            >
              <Download size={13} /> Buat Cadangan
            </button>
            <button
              type="button"
              onClick={() => setModal({ type: 'backup-restore' })}
              className="flex h-8 items-center gap-1.5 rounded-full border px-3.5 text-[12px] font-semibold hover:bg-[var(--card-hover)]"
              style={{ borderColor: 'var(--border)' }}
            >
              Pulihkan / Ekspor Terenkripsi ({snap.backups.length})
            </button>
          </div>
        </section>

        {/* Tentang & Matriks Kemampuan K1–K6 (PRD 4 & 15.3) */}
        <section className="rounded-2xl border p-4 lg:col-span-2" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck size={16} style={{ color: 'var(--accent)' }} />
              <h2 className="text-[14px] font-bold">Tentang &amp; Dukungan — Matriks Kemampuan K1–K6</h2>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-full px-2.5 py-0.5 text-[10.5px] font-bold" style={{ background: 'var(--warn-soft)', color: 'var(--warn)' }}>
                v{snap.appVersion} ({t(lang, 'previewBadge')})
              </span>
              <button
                type="button"
                onClick={() =>
                  void window.akunMuse.workspace.checkForUpdates().then((res) => setUpdateMsg(res.message))
                }
                className="flex h-7.5 items-center gap-1 rounded-full border px-3 text-[11.5px] font-semibold hover:bg-[var(--card-hover)]"
                style={{ borderColor: 'var(--border)' }}
              >
                <RefreshCw size={12} /> Cek Pembaruan
              </button>
            </div>
          </div>
          {updateMsg && (
            <p className="mb-3 rounded-xl px-3 py-2 text-[12px]" style={{ background: 'var(--sidebar)', color: 'var(--text-muted)' }}>
              {updateMsg}
            </p>
          )}

          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {snap.capabilities.map((cap) => (
              <div
                key={cap.key}
                className="rounded-xl border p-3 text-[12px]"
                style={{ background: 'var(--sidebar)', borderColor: 'var(--border)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold">
                    {cap.key} · {cap.title}
                  </span>
                  <span
                    className="shrink-0 rounded-full px-2 py-0.5 text-[9.5px] font-bold uppercase"
                    style={
                      cap.status === 'verified'
                        ? { background: 'var(--online-soft)', color: 'var(--online)' }
                        : cap.status === 'unavailable'
                          ? { background: 'var(--danger-soft)', color: 'var(--danger)' }
                          : { background: 'var(--warn-soft)', color: 'var(--warn)' }
                    }
                  >
                    {cap.status === 'verified'
                      ? 'Terverifikasi'
                      : cap.status === 'unavailable'
                        ? 'Tidak tersedia'
                        : 'Belum terbukti'}
                  </span>
                </div>
                <p className="mt-1 text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                  {cap.summary}
                </p>
              </div>
            ))}
          </div>

          {/* Diagnostik tersaring (PV-03) */}
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t pt-3" style={{ borderColor: 'var(--border)' }}>
            <button
              type="button"
              onClick={() => void window.akunMuse.diagnostics.previewLogs().then(setDiagPreview)}
              className="h-8 rounded-full border px-3.5 text-[12px] font-semibold hover:bg-[var(--card-hover)]"
              style={{ borderColor: 'var(--border)' }}
            >
              Tinjau Log Diagnostik Tersaring
            </button>
            <button
              type="button"
              onClick={() =>
                void window.akunMuse.diagnostics.exportLogs().then((res) => {
                  if (res.ok) showToast('Laporan diagnostik tersaring disimpan.', 'success')
                })
              }
              className="h-8 rounded-full border px-3.5 text-[12px] font-semibold hover:bg-[var(--card-hover)]"
              style={{ borderColor: 'var(--border)' }}
            >
              Simpan Laporan…
            </button>
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Log tidak berisi prompt, jawaban, nama akun, jalur lengkap, atau kredensial.
            </span>
          </div>

          {diagPreview && (
            <pre
              className="mt-2 max-h-40 overflow-auto rounded-xl border p-3 font-mono text-[10.5px]"
              style={{ background: 'var(--sidebar)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}
            >
              {diagPreview.lines.length > 0 ? diagPreview.lines.join('\n') : '(Belum ada catatan log)'}
            </pre>
          )}
        </section>
      </div>
    </div>
  )
}
