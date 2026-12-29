import { useEffect, useState } from 'react'
import type { QuotaType, StatsGranularity, StatsRow } from '../../../shared/types'
import { useAppStore } from '../store/useAppStore'

/** ST-01..03 (P1): Tabel statistik jujur tanpa grafik & tanpa mengisi data hilang sebagai 0%. */
export function StatisticsView(): React.JSX.Element {
  const snap = useAppStore((s) => s.snap)
  const [profileId, setProfileId] = useState<string>('')
  const [quotaType, setQuotaType] = useState<QuotaType>('general')
  const [granularity, setGranularity] = useState<StatsGranularity>('daily')
  const [rows, setRows] = useState<StatsRow[]>([])

  useEffect(() => {
    void window.akunMuse.workspace
      .getStats({ profileId: profileId || null, quotaType, granularity })
      .then(setRows)
      .catch(() => setRows([]))
  }, [profileId, quotaType, granularity, snap.observations, snap.transitions])

  return (
    <div className="flex h-full flex-col overflow-y-auto px-5 py-4">
      <div className="mb-3">
        <h1 className="text-[19px] font-bold tracking-tight">Statistik</h1>
        <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
          Ringkasan penggunaan, kejadian limit, dan pemulihan. Data hilang ditampilkan sebagai “-”, bukan 0%.
        </p>
      </div>

      {/* Filter */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <select
          aria-label="Filter profil"
          value={profileId}
          onChange={(e) => setProfileId(e.target.value)}
          className="input-field h-9 rounded-full border px-3 text-[12.5px]"
        >
          <option value="">Semua profil (gabungan)</option>
          {snap.profiles.map((p) => (
            <option key={p.id} value={p.id}>
              {p.alias}
            </option>
          ))}
        </select>

        <select
          aria-label="Jenis kuota"
          value={quotaType}
          onChange={(e) => setQuotaType(e.target.value as QuotaType)}
          className="input-field h-9 rounded-full border px-3 text-[12.5px]"
        >
          <option value="general">Kuota Umum</option>
          <option value="video">Kuota Video</option>
        </select>

        <select
          aria-label="Periode"
          value={granularity}
          onChange={(e) => setGranularity(e.target.value as StatsGranularity)}
          className="input-field h-9 rounded-full border px-3 text-[12.5px]"
        >
          <option value="daily">Harian</option>
          <option value="weekly">Mingguan (Senin)</option>
          <option value="monthly">Bulanan</option>
        </select>
      </div>

      {rows.length === 0 ? (
        <div
          className="rounded-2xl border border-dashed px-6 py-10 text-center text-[13px]"
          style={{ borderColor: 'var(--border-strong)', color: 'var(--text-muted)' }}
        >
          Belum ada data pengamatan kuota untuk filter ini. Catat pengamatan dari Detail Akun untuk mulai membentuk histori.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
          <table className="w-full border-collapse text-left text-[12.5px]">
            <thead>
              <tr className="border-b text-[11px] uppercase tracking-wide" style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}>
                <th className="px-4 py-2.5">Periode</th>
                <th className="px-4 py-2.5">Cakupan Profil</th>
                <th className="px-4 py-2.5">Penggunaan</th>
                <th className="px-4 py-2.5">Sumber</th>
                <th className="px-4 py-2.5">Kejadian Limit</th>
                <th className="px-4 py-2.5">Waktu Pulih Terakhir</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.periodKey} className="border-b last:border-b-0" style={{ borderColor: 'var(--border)' }}>
                  <td className="px-4 py-2.5 font-semibold">
                    {row.periodLabel}
                    <div className="text-[10.5px] font-normal" style={{ color: 'var(--text-muted)' }}>
                      {row.timeZone}
                    </div>
                  </td>
                  <td className="px-4 py-2.5">{row.coverageText}</td>
                  <td className="px-4 py-2.5 tabular-nums">
                    <span className="font-semibold">{row.usageDisplay}</span>
                    {row.note && (
                      <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                        {row.note}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-2.5">{row.sourceLabel}</td>
                  <td className="px-4 py-2.5 tabular-nums">{row.limitCount}</td>
                  <td className="px-4 py-2.5" style={{ color: 'var(--text-muted)' }}>
                    {row.lastRecoveredAtUtc ? new Date(row.lastRecoveredAtUtc).toLocaleString('id-ID') : '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
