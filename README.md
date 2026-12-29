# Akun Muse v3.2.1 — Prompt & Referensi → `.ZIP` → `muse.ai`

Aplikasi desktop **Windows 10/11 (x64)** yang super simpel untuk menggabungkan **prompt alur video lengkap (0% → 100%)** dan **bahan referensi multimodal** (gambar, video, audio) menjadi satu file **`.ZIP`**, lalu langsung mengirimkannya ke akun **`muse.ai`** Anda (`Muse 1`, `Muse 2`, dst.).

---

## Alur Kerja 3 Halaman

1. **Buat Paket (`Ctrl+1`)**
   - **Prompt Alur Video:** Tulis instruksi video lengkap dari awal (0%) hingga akhir (100%).
   - **Bahan Referensi Multimodal:** Seret & lepas (*drag & drop*) gambar, video, atau audio — otomatis diberi tag `@Bahan01`, `@Bahan02`, dst.
   - **Kirim ke Muse:** Pilih akun tujuan, centang *Langsung kirim otomatis* jika diinginkan, lalu klik **Buat ZIP & Buka di Muse →**. Aplikasi otomatis merakit `<nama-paket>-muse-kit.zip` berisi `00-INSTRUKSI-MUSE.md`, `01-MANIFEST.json`, dan folder `assets/`, membuka `muse.ai`, lalu memasukkan `.ZIP` & instruksi secara otomatis.
2. **Layar Muse (`Ctrl+2`)**
   - Menampilkan halaman resmi `muse.ai` **layar penuh** (tanpa panel samping Dock yang mengganggu), dilengkapi bar navigasi, indikator akun, zoom, *Tahan Render*, dan *Akun Limit*.
   - Jika halaman `muse.ai` mengubah struktur DOM atau file `.ZIP` > 80 MB, aplikasi melaporkan status secara jujur dan instruksi tetap disalin ke clipboard (`Ctrl+V`).
3. **Akun & Paket (`Ctrl+3`)**
   - **Akun Muse:** Kelola hingga **20 akun terisolasi**, cooldown limit (`+1j`, `+3j`, `+6j`, `Reset`), buka, edit, bersihkan cache saja, logout, atau hapus.
   - **Riwayat ZIP & Video:** Kartu `.ZIP` yang dapat di-drag & drop atau dibuka di Explorer, serta pemutar video hasil unduhan Muse via `muse-vault://media/<id>`.
   - **Pengaturan:** Tema (`Gelap` / `Terang` / `Sistem`), Mode Hemat, meter RAM/CPU, folder media, serta cadangan/pemulihan.

---

## Ketahanan Data & Keamanan

- **Akun tetap utuh saat pembaruan:** Seluruh data persisten tetap berada di `%LOCALAPPDATA%\Akun Muse\v2` (`deleteAppDataOnUninstall: false`). `SCHEMA_VERSION = 3` mempertahankan tabel `workflow_projects` secara kompatibel penuh.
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
