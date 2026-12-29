# Akun Muse v3.0.0 — Cinema Studio Edition

Aplikasi desktop **Windows 10/11 (x64)** yang menggabungkan **Cinema Studio ala Higgsfield** (kontrol kamera, lensa, framing/angles, pencahayaan, atmosfer, timeline multi-beat, audio native, & referensi multimodal `@Image1`/`@Video1`/`@Audio1`) dengan **ruang kerja multi-akun `muse.ai` yang terisolasi dan aman**.

> **Jalur C — Assisted Cinema Studio (Aman untuk Akun)**  
> Seluruh prompt sinematik disusun secara lokal oleh kompilator **Muse Video 2**, disalin otomatis ke clipboard saat Anda klik **Buka & Siapkan di Muse**, dan Anda sendiri yang menekan `Ctrl+V` serta klik **Generate** di halaman resmi `muse.ai`. Tanpa otomasi bot / tanpa pembajakan endpoint internal / tanpa menyalin cookie.

---

## Fitur Utama

| Area | Fitur |
| --- | --- |
| **Cinema Studio (`Ctrl+1`)** | Antarmuka 3 kolom Obsidian Dark / Crisp Light: **Proyek & Storyboard** (termasuk 5 Template Sinematik 1-klik), **Kontrol Sutradara Visual** (20 preset gerakan kamera, kecepatan, framing, angles, 6 kamera film/digital, lensa, aperture, 8 preset pencahayaan, atmosfer, audio native, timeline multi-beat `5–30 detik`, referensi multimodal `@Tag`), dan **Prompt Compiler Live + Smart Account Launcher**. |
| **Layar Muse + Dock Studio (`Ctrl+2`)** | Menjalankan halaman resmi `muse.ai` dengan partisi Chromium terisolasi (`persist:profile_<id>`). **Dock Studio** berada di sisi kiri (tidak menimpa halaman Muse) untuk **1-klik Salin Prompt**, **Salin Path / Buka Explorer** referensi, ubah status shot (`Draf` / `Di Muse` / `Render` / `Selesai`), serta tombol **Tahan Render** dan **Akun Limit (Cooldown)**. |
| **Galeri & Aset (`Ctrl+3`)** | Brankas media lokal dengan streaming aman `muse-vault://media/<id>` (mendukung pemutaran `<video>` / `<img>` / `<audio>`). Video yang diunduh dari layar Muse otomatis masuk ke Galeri dan **tertaut ke shot yang sedang aktif**. |
| **Akun & Sistem (`Ctrl+4`)** | Kelola hingga **20 akun muse.ai** terisolasi (status `Siap`, `Sedang Render`, `Cooldown`, `Perlu Login`), tombol cooldown cepat (`+1j`, `+3j`, `+6j`), ubah folder Galeri, tema (`Obsidian Gelap` / `Terang` / `Sistem`), Mode Hemat, meter RAM/CPU real-time, serta cadangan otomatis & ekspor terenkripsi AES-256-GCM. |

---

## Keamanan & Ketahanan Data

- **Pembaruan tanpa kehilangan akun:** Data persisten tetap disimpan di `%LOCALAPPDATA%\Akun Muse\v2` (`deleteAppDataOnUninstall: false`). Migrasi SQLite `SCHEMA_VERSION = 1 → 2` berjalan **non-destruktif** — seluruh akun login sebelumnya (`Muse 1`, `Muse 2`, dst.) dan partisi sesinya tetap utuh.
- **Proteksi Render di Latar Belakang:** Menandai akun sebagai **Sedang Render** menjaga halaman tetap hidup saat Anda berpindah menyiapkan shot berikutnya di akun lain. Tombol **Tidurkan Idle** melepas semua halaman yang tidak sedang dipakai.
- **Privasi & Isolasi:** `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, Chrome Reduced UA (`Chrome/<MAJOR>.0.0.0`), kebijakan `WebRTC disable_non_proxied_udp`, dan deteksi login hanya memakai metadata cookie (`name`, `domain`, `httpOnly`) tanpa membaca nilai cookie.

---

## Pintasan Keyboard

Pintasan dinonaktifkan ketika Anda mengetik di dalam kolom input/textarea.

| Pintasan | Fungsi |
| --- | --- |
| `Ctrl + 1` | Buka **Cinema Studio** |
| `Ctrl + 2` | Buka **Layar Muse** |
| `Ctrl + 3` | Buka **Galeri & Aset** |
| `Ctrl + 4` | Buka **Akun & Sistem** |
| `Ctrl + N` | Tambah akun muse.ai baru |
| `Ctrl + PageUp` / `Ctrl + PageDown` | Pindah akun sebelumnya / berikutnya |

---

## Perintah Pengembangan

```powershell
npm.cmd install        # pasang dependensi
npm.cmd run dev        # jalankan mode dev dengan hot reload
npm.cmd run typecheck  # cek TypeScript (tsc --noEmit)
npm.cmd run test       # jalankan Vitest (6 file, 23 pengujian)
npm.cmd run check      # typecheck + test
npm.cmd run build      # build produksi main/preload/renderer
npm.cmd run build:win  # typecheck + build + installer NSIS x64 di dist/
```

Lihat juga ringkasan arsitektur di [docs/cinema-studio-architecture.md](docs/cinema-studio-architecture.md).
