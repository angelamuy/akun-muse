import type { CapabilityRecord } from './types'

/**
 * Matriks kemampuan layanan K1–K6 yang jujur sesuai PRD Bagian 4.
 * Tidak ada kemampuan yang diklaim terverifikasi tanpa bukti resmi nyata.
 */
export function buildCapabilityMatrix(checkedAtUtc = Date.now()): CapabilityRecord[] {
  return [
    {
      key: 'K1',
      title: 'Login resmi & isolasi profil (Win10 build 17763)',
      status: 'verified',
      summary: 'WebContentsView dengan partisi persist:profile_<id>, Reduced Chrome UA, dan popup OAuth mempertahankan window.opener.',
      evidence: 'Uji otomatis runtime Electron 45.8.2 / Chromium 156 pada Windows 10 Enterprise LTSC 2019 build 17763.',
      fallbackBehavior: 'Jika login gagal di kandidat baru, pertahankan instalasi lama.',
      checkedAtUtc
    },
    {
      key: 'K2',
      title: 'Pembacaan kuota umum, video & jadwal reset resmi',
      status: 'unproven',
      summary: 'Belum tersedia API resmi Muse yang terdokumentasi untuk pembacaan kuota terprogram.',
      evidence: 'Pengamatan kuota dicatat secara manual atau ketika bukti resmi tersedia.',
      fallbackBehavior: 'Bidang kosong tampil sebagai “Belum diketahui” dengan aksi Lihat di Muse & Catat Pengamatan.',
      checkedAtUtc
    },
    {
      key: 'K3',
      title: 'Pembaruan kuota/pekerjaan di latar belakang',
      status: 'unproven',
      summary: 'Pembaruan latar otomatis dinonaktifkan karena izin layanan belum terbukti.',
      evidence: 'Mengikuti aturan PF-02: tanpa K3, tidak ada polling latar.',
      fallbackBehavior: 'Gunakan data terakhir beserta waktu pengamatan; perbarui saat membuka Muse.',
      checkedAtUtc
    },
    {
      key: 'K4',
      title: 'Identitas pekerjaan & bukti eksekusi mandiri di server',
      status: 'unproven',
      summary: 'Belum ada endpoint status pekerjaan resmi yang terbukti independen dari halaman terbuka.',
      evidence: 'Mengikuti aturan HB-01: halaman dengan pekerjaan aktif/ambigu dilindungi.',
      fallbackBehavior: 'Pertahankan halaman tetap hidup, tampilkan “Perlu diperiksa”, dan arahkan ke riwayat Muse.',
      checkedAtUtc
    },
    {
      key: 'K5',
      title: 'Akses resmi konteks percakapan, lampiran & hasil',
      status: 'unproven',
      summary: 'Riwayat penuh situs tidak disalin secara diam-diam.',
      evidence: 'Mengikuti aturan CT-01 & PV-02.',
      fallbackBehavior: 'Gunakan draf lokal terlindungi DPAPI, teks pilihan pengguna, dan materi lokal yang diimpor.',
      checkedAtUtc
    },
    {
      key: 'K6',
      title: 'Pemindahan tugas lintas akun resmi dalam grup',
      status: 'unavailable',
      summary: 'Pengalihan otomatis lintas akun dinonaktifkan.',
      evidence: 'Tidak ada mekanisme pemindahan tugas resmi lintas akun yang menjamin satu pekerjaan.',
      fallbackBehavior: 'Pertahankan draf, tampilkan waktu reset (bila diketahui), dan tunggu keputusan pengguna.',
      checkedAtUtc
    }
  ]
}
