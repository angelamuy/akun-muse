# Akun Muse (`2.0.0-preview.1` · Pratinjau Terbatas)

Aplikasi desktop **Windows 10/11 (x64)** untuk mengelola hingga **20 profil akun muse.ai** secara terisolasi dalam satu jendela. Dibangun di atas **Electron 45.8.2**, **Chromium 156**, dan database lokal **SQLite (`node:sqlite` WAL)** tanpa dependensi native C++.

> **Status rilis: Pratinjau Terbatas (`2.0.0-preview.1`)**  
> Isolasi sesi multi-akun dan login resmi (**K1**) telah terverifikasi pada Windows 10 Enterprise LTSC 2019 build 17763. Kemampuan API resmi muse.ai untuk pembacaan kuota otomatis (**K2**), pembaruan latar (**K3**), pelacakan pekerjaan independen server (**K4**), akses konteks percakapan resmi (**K5**), dan pengalihan lintas akun otomatis (**K6**) **belum terbukti / tidak tersedia**, sehingga seluruh bidang yang belum diketahui ditampilkan jujur sebagai **“Belum diketahui”** atau dinonaktifkan secara aman.

Lihat laporan evaluasi lengkap di [docs/r0-evaluation.md](docs/r0-evaluation.md) dan pemetaan uji penerimaan `T01–T30` di [docs/acceptance-report.md](docs/acceptance-report.md).

---

## ✨ Fitur Utama

| Area | Fitur |
| --- | --- |
| **Dashboard-First (0 view saat start)** | Membuka Dashboard lokal terlebih dahulu tanpa memuat halaman muse.ai otomatis. Menampilkan 6 penghitung (`Total`, `READY`, `VIDEO LIMIT`, `LIMIT`, `LOGIN REQUIRED`, `WORKING`), pencarian `Ctrl+K`, dan filter `Perlu diperiksa`. |
| **Isolasi Sesi & Keamanan** | Maksimal **20 profil** dengan partisi Chromium terpisah (`persist:profile_<id>`), Chrome Reduced UA (`Chrome/<MAJOR>.0.0.0`), kebijakan izin *default-deny*, proteksi `WebRTC disable_non_proxied_udp`, dan popup OAuth yang mempertahankan `window.opener`. |
| **Kuota Terpisah & Statistik** | Kuota Umum dan Kuota Video dicatat terpisah, dengan prioritas `Jadwal Resmi > Estimasi (5 siklus valid, rentang ≤ 15 menit, sebaran ≤ 30 menit) > Belum diketahui`, serta tabel statistik Harian/Mingguan/Bulanan. |
| **Giliran Video & Pemulihan (VD-01..06)** | Satu giliran video aktif terkelola pada satu waktu, pencegahan pengiriman ulang otomatis saat status ambigu (`VD-04`), serta pemulihan aman setelah crash atau shutdown tidak bersih. |
| **Hibernasi 4 Tingkat Tanpa Jeda** | Melepas halaman menganggur segera saat diminimalkan/berpindah atau di bawah tekanan RAM/CPU (`PF-01` dengan *hysteresis* 30 detik), sambil melindungi halaman yang sedang login, unggah/unduh, menulis draf, atau menjalankan tugas bergantung halaman (`HB-01`). |
| **Penyimpanan, Media & Cadangan** | Database SQLite WAL di `%LOCALAPPDATA%\Akun Muse\v2`, draf terlindungi DPAPI (`safeStorage`), impor media atomik dengan deduplikasi SHA-256 & penjaga ruang disk `< 15 GB` / pulih `≥ 17 GB`, serta cadangan otomatis harian (rotasi 7 salinan valid) dan ekspor terenkripsi AES-256-GCM. |
| **Pembaruan & Migrasi Otomatis** | Seluruh pembaruan v2.x mempertahankan profil, sesi login, pengaturan, draf, dan media di `%LOCALAPPDATA%\Akun Muse\v2` (`deleteAppDataOnUninstall: false`). Profil warisan v1 (`%APPDATA%\Akun Muse\workspace-data.json`) terbawa otomatis sekali saat peluncuran perdana tanpa tombol impor manual dan tanpa mengubah berkas sumber (perlu login ulang sekali). |
| **Privasi & Diagnostik** | Log JSONL tersaring (`PV-03`) dengan ID disamarkan SHA-256 dan pembersihan otomatis 14 hari. Tanpa telemetri bawaan. |
| **UI Meta × muse.ai** | 6 layar (`Dashboard`, `Detail Profil`, `Muse`, `Aktivitas & Hasil`, `Statistik`, `Pengaturan & Tentang`), tema Terang/Gelap/Sistem, Bahasa Indonesia/English, dan Mode Hemat (menonaktifkan animasi nonesensial). |

---

## 🚀 Cara Menjalankan

### Pengguna umum

1. Jalankan installer **`dist\Akun-Muse-Setup-2.0.0-preview.1.exe`**.
2. Ikuti panduan instalasi (*per-user*, data aplikasi lama tidak dihapus saat uninstall).
3. Buka **Akun Muse** dari Start Menu atau Desktop.

Alternatif tanpa instalasi: jalankan `dist\win-unpacked\Akun Muse.exe`.

> **Catatan instalasi:** Installer ini **belum ditandatangani kode (unsigned)** dan menyertakan runtime Chromium sehingga ukurannya melebihi target ideal `NF-01` (≤ 20 MB). Jika ruang kosong volume data (`C:`) berada di bawah **15 GB**, aplikasi otomatis menampilkan peringatan dan menunda penyalinan otomatis.

### Lokasi Data

| Jenis Data | Lokasi |
| --- | --- |
| Data v2 (SQLite, media, cadangan, log) | `%LOCALAPPDATA%\Akun Muse\v2\` |
| Sumber warisan v1 (hanya-baca untuk migrasi) | `%APPDATA%\Akun Muse\workspace-data.json` |

---

## ⌨️ Pintasan Keyboard Aman (`UX-02`)

Pintasan dinonaktifkan ketika fokus berada di kolom teks halaman Muse agar tidak mengganggu pengetikan.

| Pintasan | Fungsi |
| --- | --- |
| `Ctrl + N` | Tambah akun baru |
| `Ctrl + K` | Fokus pencarian alias di Dashboard |
| `Ctrl + PageUp` / `Ctrl + PageDown` | Pindah profil sebelumnya / berikutnya |
| `Ctrl + R` | Muat ulang halaman aktif (dengan konfirmasi risiko bila ada draf/tugas) |

---

## 🛠️ Struktur Proyek

```text
docs/
  r0-evaluation.md            Evaluasi teknis R0, benchmark perangkat nyata & matriks K1–K6
  acceptance-report.md        Pemetaan hasil verifikasi T01–T30 & batasan rilis pratinjau
resources/
  icon.png                    Ikon aplikasi 256×256
src/
  shared/                     constants, types, schemas (Zod), quota-engine, i18n,
                              capabilities (K1–K6), context-continuation, url-policy
  main/
    index.ts                  Entry point (setPath sebelum single-instance lock, Dashboard-first)
    db/database.ts            SQLite WAL via node:sqlite (Node 24 bawaan Electron 45)
    core/                     crypto-helper, logger, resource-monitor, backup-manager,
                              migration-manager, media-manager, notification-manager,
                              hibernation-policy
    session-manager.ts        Partisi persist:profile_<id>, Reduced Chrome UA, permissions, downloads
    popup-manager.ts          Popup OAuth terisolasi per profil
    view-manager.ts           Pool WebContentsView, 4-tier hibernation, WebRTC policy, shortcuts
    window-manager.ts         BrowserWindow, persistensi bounds, guard close & minimize
    context-menu.ts           Menu konteks native Electron
    ipc-handlers.ts           Handler IPC tervalidasi Zod
  preload/
    index.ts                  contextBridge aman (window.akunMuse)
  renderer/src/
    components/               Sidebar, TopControlStrip, ProfileIcon, BrandMark,
                              CrashRecoveryOverlay, DbRecoveryScreen
      modals/                 Profile, Delete, RecordObservation, Job/Ambiguous/Reload,
                              ContinueContext, BackupRestore, ExitConfirm
    views/                    DashboardView, ProfileDetailView, ActivityResultsView,
                              StatisticsView, SettingsView
    hooks/                    useShortcuts, useViewportSync
    store/                    Zustand store (useAppStore)
tests/                        6 file unit/integrasi Vitest (41 pengujian)
```

---

## 💻 Perintah Pengembangan

```powershell
npm.cmd install        # pasang dependensi
npm.cmd run dev        # jalankan dengan hot reload
npm.cmd run typecheck  # cek TypeScript (tsc --noEmit)
npm.cmd run test       # jalankan Vitest (41 pengujian)
npm.cmd run check      # typecheck + test
npm.cmd run build      # build produksi main/preload/renderer
npm.cmd run build:win  # typecheck + build + installer NSIS x64 di dist/
```

---

## Catatan Keamanan & Privasi

- **Jangan login akun muse.ai yang sama pada dua profil berbeda.** Gunakan satu profil per akun.
- Aplikasi **tidak** menyimpan atau mencadangkan cookie/token login ke dalam file backup maupun log.
- `contextIsolation: true`, `nodeIntegration: false`, dan `sandbox: true` aktif untuk seluruh jendela dan `WebContentsView`.
