import { useEffect, useState } from 'react'
import { RELATIVE_TIME_TICK_MS } from '../../../shared/constants'

/** Format waktu relatif bahasa Indonesia: "baru saja", "3 menit yang lalu", "18 jam yang lalu". */
export function formatRelativeTime(timestamp: number | null | undefined, now: number): string {
  if (!timestamp) return 'Belum pernah dibuka'
  const diff = Math.max(0, now - timestamp)
  const sec = Math.floor(diff / 1000)
  if (sec < 15) return 'baru saja'
  if (sec < 60) return `${sec} detik yang lalu`
  const min = Math.floor(sec / 60)
  if (min < 60) return `${min} menit yang lalu`
  const hours = Math.floor(min / 60)
  if (hours < 24) return `${hours} jam yang lalu`
  const days = Math.floor(hours / 24)
  if (days < 30) return `${days} hari yang lalu`
  const months = Math.floor(days / 30)
  if (months < 12) return `${months} bulan yang lalu`
  const years = Math.floor(days / 365)
  return `${years} tahun yang lalu`
}

/** Jam yang diperbarui otomatis setiap 30 detik untuk teks waktu relatif live. */
export function useNow(intervalMs = RELATIVE_TIME_TICK_MS): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(t)
  }, [intervalMs])
  return now
}

export function useRelativeTime(timestamp: number | null | undefined): string {
  const now = useNow()
  return formatRelativeTime(timestamp, now)
}
