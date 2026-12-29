# Akun Muse v3.2.0 — Prompt & Referensi → `.ZIP` → `muse.ai`

Aplikasi desktop **Windows 10/11 (x64)** yang super simpel untuk menggabungkan **prompt alur video lengkap (0% → 100%)** dan **bahan referensi multimodal** (gambar, video, audio) menjadi satu file **`.ZIP`**, lalu langsung **drag & drop** atau **1-klik masukkan ke akun `muse.ai`** Anda (`Muse 1`, `Muse 2`, dst.).

---

## Alur Kerja 3 Halaman

1. **Buat Paket (`Ctrl+1`)**
   - **Prompt Alur Video:** Tulis instruksi video lengkap dari awal (0%) hingga akhir (100%), tersedia 3 contoh cepat (*Iklan Produk*, *Cerita Pendek*, *Reels 9:16*).
   - **Bahan Referensi Multimodal:** Seret & lepas (drag & drop) gambar, video, atau audio ke kotak unggah — otomatis diberi tag `@Bahan01`, `@Bahan02`, dst.
   - **Rakit `.ZIP` & Kirim ke Muse:** Hasilkan `<nama-paket>-muse-kit.zip` berisi:
     - `00-INSTRUKSI-MUSE.md` (prompt lengkap + tabel referensi)
     - `01-MANIFEST.json` (metadata terstruktur)
     - `assets/ref-01-<nama-file>` (seluruh bahan referensi)
   - Kartu `.ZIP` yang sudah jadi dapat langsung **di-drag & drop** ke Muse atau folder lain, atau klik **Buat ZIP & Buka di Muse** (dengan opsi centang *Langsung kirim otomatis*).
2. **Layar Muse (`Ctrl+2`)**
   - Menampilkan `muse.ai` untuk akun yang dipilih lengkap dengan **Dock Paket ZIP** (`276px`):
     - Kartu `.ZIP` **drag & drop** langsung ke Muse.
     - Tombol 1-klik **Masukkan ZIP & Instruksi** (+ checkbox *Langsung tekan Kirim otomatis*, tidak dicentang secara default).
     - Cadangan **Salin Instruksi (`Ctrl+V`)**, **Tahan Render**, dan **Akun Siap →**.
   - Jika halaman `muse.ai` mengubah struktur DOM atau file `.ZIP` > 80 MB, aplikasi melaporkan status dengan jujur dan kartu drag & drop + clipboard tetap tersedia.
3. **Akun & Paket (`Ctrl+3`)**
   - **Akun Muse:** Kelola hingga **20 akun terisolasi**, cooldown limit (`+1j`, `+3j`, `+6j`, `Reset`), buka, edit, bersihkan cache saja, logout, atau hapus.
   - **Riwayat ZIP & Video:** Kartu `.ZIP` draggable dan pemutar video hasil unduhan Muse via `muse-vault://media/<id>`.
   - **Pengaturan:** Tema (`Gelap` / `Terang` / `Sistem`), Mode Hemat, meter RAM/CPU, folder media, serta cadangan/pemulihan.

---

## Ketahanan Data & Keamanan

- **Akun tetap utuh saat pembaruan:** Seluruh data persisten tetap berada di `%LOCALAPPDATA%\Akun Muse\v2` (`deleteAppDataOnUninstall: false`). `SCHEMA_VERSION = 3` mempertahankan tabel `workflow_projects` v3.1 secara kompatibel penuh.
- **Zero-dependency PKZIP Engine:** Dibangun murni dengan `node:zlib` bawaan di [src/main/core/zip-builder.ts](src/main/core/zip-builder.ts).

---

## Perintah Pengembangan

```powershell
npm.cmd run dev        # mode dev hot reload
npm.cmd run typecheck  # cek TypeScript
npm.cmd run test       # Vitest (6 file, 24 pengujian)
npm.cmd run check      # typecheck + test
npm.cmd run build      # build produksi
npm.cmd run build:win  # build + installer NSIS x64 di dist/
```

Lihat detail teknis di [docs/cinema-studio-architecture.md](docs/cinema-studio-architecture.md).
