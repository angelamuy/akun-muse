# Evaluasi Teknis R0 — Akun Muse `2.0.0-preview.1`

Dokumen ini mencatat hasil pengukuran nyata pada perangkat target sesuai protokol **PRD Bagian 13 (R0)**, audit kemampuan layanan **K1–K6 (Bagian 4)**, serta keputusan arsitektur secara jujur tanpa angka rekaan.

---

## 1. Perangkat & Lingkungan Uji

| Parameter | Nilai Terukur |
| --- | --- |
| Perangkat | ASUS VivoBook X505ZA (AMD Ryzen 5 2500U, 8 logical CPU) |
| Sistem Operasi | Windows 10 Enterprise LTSC 2019, build **17763** (x64) |
| RAM Tersedia (total usable) | **6.95 GiB** (≈ 2.81 GiB bebas saat audit awal) |
| Ruang Disk Volume Data (`C:` / `%LOCALAPPDATA%`) | **7.04 GB bebas** (di bawah ambang peringatan PRD **15 GB**) |
| Ruang Disk Volume Proyek (`E:`) | **≈ 90.12 GB bebas** |
| Runtime Aplikasi | Electron **45.8.2** (Node **24.24.0**, Chromium **156.0.8078.159**) |
| Toolchain Host | Node v26.13.1; **tidak ada** `rustc`, `cargo`, MSVC `cl.exe`, atau WebView2 Runtime |

---

## 2. Keputusan Arsitektur (PRD Bagian 13.3)

**Pilihan yang dipertahankan:** **Electron 45.8.2 + `node:sqlite` (bawaan Node 24) — tanpa dependensi native C++.**

Alasan berbasis fakta:
1. Mesin target tidak memiliki toolchain Rust (`rustc`/`cargo`), MSVC Build Tools, maupun WebView2 Runtime, dan ruang kosong `C:` hanya ~7.04 GB sehingga tidak layak memasang toolchain kompilasi besar.
2. `node:sqlite` (`DatabaseSync`, mode WAL) tersedia langsung di dalam Electron 45 tanpa `node-gyp` dan terbukti berjalan lancar pada build produksi (`out/main/index.js` dengan `external: ['node:sqlite']`).
3. Chromium 156 yang dibundel memastikan perilaku login, partisi `persist:profile_<id>`, Chrome Reduced UA, dan popup OAuth tetap konsisten di Windows 10 LTSC 2019 build 17763.

**Trade-off / Kesenjangan Jujur terhadap PRD `NF-01`:**
- Target ukuran installer ideal PRD `NF-01` adalah **≤ 20 MB**.
- Installer Electron nyata: **`124,608,139` byte (`118.84 MB`)** untuk `dist/Akun-Muse-Setup-2.0.0-preview.1.exe` (dan **`407,564,254` byte / `388.68 MB`** untuk `dist/win-unpacked`).
- Target ≤ 20 MB **tidak tercapai** selama runtime Chromium dibundel bersama aplikasi. Ini diungkapkan secara transparan pada rilis `2.0.0-preview.1` (`Pratinjau Terbatas`).

---

## 3. Hasil Benchmark & Uji Runtime Electron 45

Diukur pada 29 Desember 2026 (`2026-12-28T23:55:09Z`–`2026-12-29T00:01Z`) di perangkat target:

| Metrik | Nilai Terukur | Catatan |
| --- | --- | --- |
| Waktu start ke shell minimal (`bench.cjs`) | **869 ms** | `BrowserWindow` lokal tanpa `WebContentsView` Muse |
| Waktu muat Dashboard React (`capture-ui.cjs`) | **1,772 ms** | 20 profil mock, 0 `WebContentsView` aktif |
| RAM Dashboard diam (shell minimal) | **224 MB** (0% CPU, 4 proses) | `app.getAppMetrics()` working set |
| RAM Dashboard diam (UI React nyata, 20 profil) | **296 MB** (4 proses) | Hasil `capture-ui.cjs` |
| RAM aplikasi terpaket `Akun Muse.exe` (6 detik idle) | **296.72 MB** (4 proses) | Smoke-test `dist\win-unpacked\Akun Muse.exe` dengan `LOCALAPPDATA` terisolasi |
| RAM 1 halaman lokal aktif (`WebContentsView`) | **275 MB** (0.52% CPU, 5 proses) | Halaman uji HTTP lokal minimal (halaman muse.ai nyata akan lebih berat) |
| RAM setelah pelepasan 1 halaman (`afterRelease`) | **234 MB** (0.49% CPU, 4 proses) | Turun 41 MB dan proses renderer dilepas bersih |
| `node:sqlite` WAL di dalam Electron 45 | **Lulus (`ok`)** | Menulis & membaca tabel SQLite lokal tanpa modul native eksternal |
| `safeStorage.isEncryptionAvailable()` (DPAPI) | **`true`** | Catatan: API sinkron memunculkan peringatan depresiasi Electron menuju `isAsyncEncryptionAvailable` |
| Isolasi cookie lintas partisi (`persist:profile_A` vs `B`) | **Lulus (`true`)** | Cookie `user=A` tidak terbaca dari sesi B |
| Chrome Reduced UA (`navigator.userAgent`) | **Lulus (`true`)** | `Chrome/156.0.0.0`, tanpa token `Electron/` |
| Menu default aplikasi dinonaktifkan | **Lulus (`true`)** | `Menu.getApplicationMenu() === null` |
| `fs.statfsSync` ruang kosong `%LOCALAPPDATA%` | **7.04 GB** | Mengaktifkan banner peringatan disk `< 15 GB` secara nyata |

> **Catatan keterbatasan pengukuran:** Uji beban penuh pada **20 profil nyata dengan login muse.ai aktif** (termasuk profil video berat & popup OAuth live ke server muse.ai) **belum dijalankan secara manual** dalam sesi otomatis ini karena tidak menggunakan kredensial akun pengguna nyata.

---

## 4. Matriks Kemampuan Layanan (`K1–K6`)

Sesuai PRD Bagian 4, tidak ada kemampuan yang diklaim terverifikasi tanpa bukti nyata:

| Kode | Kemampuan | Status | Bukti / Perilaku Aman |
| --- | --- | --- | --- |
| **K1** | Login resmi & isolasi profil (Win10 build 17763) | **Terverifikasi** | Partisi `persist:profile_<id>`, Reduced Chrome UA `156.0.0.0`, popup OAuth mempertahankan `window.opener`, diuji runtime Electron 45.8.2. |
| **K2** | Pembacaan kuota umum, video & jadwal reset resmi | **Belum terbukti** | API resmi muse.ai untuk pembacaan kuota tidak tersedia/terdokumentasi; aplikasi mencatat pengamatan manual dan menampilkan “Belum diketahui” bila kosong. |
| **K3** | Pembaruan kuota/pekerjaan di latar belakang | **Belum terbukti** | Polling latar dinonaktifkan (`PF-02`) karena izin layanan belum terbukti. |
| **K4** | Identitas pekerjaan & bukti eksekusi mandiri di server | **Belum terbukti** | Halaman dengan pekerjaan aktif/ambigu dilindungi (`HB-01`) dan diarahkan ke riwayat Muse. |
| **K5** | Akses resmi konteks percakapan, lampiran & hasil | **Belum terbukti** | Riwayat penuh situs tidak disalin diam-diam; memakai draf lokal DPAPI & media lokal (`CT-01`, `PV-02`). |
| **K6** | Pemindahan tugas lintas akun resmi dalam grup | **Tidak tersedia** | Pengalihan otomatis lintas akun dinonaktifkan; hanya menawarkan draf lokal & keputusan sadar pengguna. |

Karena **K2–K6** belum terbukti/tidak tersedia, versi ini dirilis secara jujur sebagai **`2.0.0-preview.1` (`Pratinjau Terbatas`)**.

---

## 5. Ringkasan Audit Visual (`1366 × 768`)

Seluruh 6 layar (`Dashboard Terang`, `Dashboard Gelap`, `Detail Profil`, `Aktivitas & Hasil`, `Statistik`, `Pengaturan & Tentang`) telah dirender dan diperiksa pada resolusi `1366 × 768` menggunakan data 20 profil:
- `scrollW: 1350`, `clientW: 1350` (tanpa *horizontal overflow*).
- Alias panjang terpotong rapi dengan elipsis dan `title` penuh.
- 6 penghitung Dashboard, kombinasi badge `READY + VIDEO LIMIT + ☾ WORKING`, `LOGIN REQUIRED`, banner disk `< 15 GB`, dan banner pemulihan tampil jelas dan terbaca pada tema Terang maupun Gelap.
- Ditemukan dan diperbaiki selama audit visual: label enum mentah `job.status` dan `job.downloadState` pada `ActivityResultsView.tsx` serta `ProfileDetailView.tsx` kini tampil dalam Bahasa Indonesia (`Diproses`, `Belum Pasti`, `Selesai`, `Belum lokal`, `Tersimpan lokal`, dll.).
