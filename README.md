# Akun Muse v3.1.0 — Guided Video Workflow & `.ZIP` Production Kit

Aplikasi desktop **Windows 10/11 (x64)** untuk menyusun **alur video lengkap (0% → 100%)** dalam **5 langkah yang tenang dan mudah dipahami**, merakit seluruh instruksi + storyboard + bahan referensi secara otomatis menjadi **folder & arsip `.ZIP`**, lalu menyerahkannya ke akun **`muse.ai`** Anda yang sudah login (`Muse 1`, `Muse 2`, dst.).

> **Jalur C Aman (Tanpa Otomasi Bot / Tanpa Risiko Banned)**  
> Aplikasi merakit paket `.ZIP` lokal yang rapi dan menyalin pesan instruksi ke clipboard. Anda sendiri yang mengunggah file `.ZIP` dan menekan `Ctrl+V` di halaman resmi `muse.ai`.

---

## Alur Kerja 5 Langkah (`Alur Produksi` — `Ctrl+1`)

1. **Konsep & Template:** Pilih salah satu dari **5 template alur cerita lengkap** (*Iklan Produk Komersial*, *Film Pendek Sinematik*, *Reels / TikTok 9:16*, *Showcase Karakter & Fashion*, *Cerita Dokumenter*), lalu isi judul, ringkasan, rasio, dan mode audio.
2. **Gaya Visual & Kamera:** Atur kamera film/digital, lensa, aperture, pencahayaan, atmosfer, dan aturan konsistensi karakter/produk yang berlaku seragam di seluruh adegan.
3. **Alur Adegan (0% → 100%):** Edit satu adegan per fokus (Babak `Pembuka / Pengembangan / Klimaks / Penutup`, durasi, transisi, subjek/aksi, latar, gerakan kamera, framing/angle, dan audio/dialog).
4. **Bahan & Rakit ZIP:** Tambahkan gambar, video, atau audio referensi (`@Asset01`, `@Asset02`, …). Klik **Rakit Folder & Paket ZIP Sekarang** — otomatis membentuk:
   - `00-INSTRUKSI-UTAMA-MUSE.md` (brief lengkap 0%–100% + tabel referensi + aturan konsistensi)
   - `01-STORYBOARD-TIMELINE.json` (manifest terstruktur ber-timecode)
   - `02-PROMPT-PER-ADEGAN.txt` (prompt siap salin per adegan)
   - `assets/` (seluruh bahan referensi Anda)
   - `<nama-proyek>-muse-kit.zip` (PKZIP standar UTF-8, zero-dependency, `DEFLATE` teks + `STORE` media)
5. **Serahkan ke Muse:** Pilih akun Muse yang **Siap**, periksa pesan instruksi, lalu klik **Buka Muse & Serahkan ZIP** — membuka **Layar Muse (`Ctrl+2`)** dengan **Dock Serah-Terima ZIP** di samping untuk **1-klik Salin Path ZIP**, **Tampilkan ZIP (Drag & Drop)**, **Salin Instruksi (`Ctrl+V`)**, **Tahan Hidup**, dan **Pindah ke Akun Siap**.

Menu lain:
- **Paket & Galeri (`Ctrl+3`):** Kelola semua arsip `.ZIP` siap kirim serta tonton video hasil unduhan Muse (streaming aman via `muse-vault://media/<id>`).
- **Akun & Sistem (`Ctrl+4`):** Kelola hingga **20 akun terisolasi**, cooldown limit (`+1j`, `+3j`, `+6j`, `Reset Siap`), ubah folder Galeri/ZIP, tema (`Obsidian Gelap` / `Terang` / `Sistem`), Mode Hemat, dan cadangan terenkripsi AES-256-GCM.

---

## Ketahanan Data & Keamanan

- **Akun tetap utuh saat pembaruan:** Seluruh data persisten tetap berada di `%LOCALAPPDATA%\Akun Muse\v2` (`deleteAppDataOnUninstall: false`). Migrasi SQLite `SCHEMA_VERSION = 1/2 → 3` berjalan non-destruktif sehingga `Muse 1`, `Muse 2`, dan seluruh sesi login tetap utuh.
- **Zero-dependency PKZIP Engine:** Dibangun murni dengan `node:zlib` bawaan di [src/main/core/zip-builder.ts](src/main/core/zip-builder.ts).

---

## Perintah Pengembangan

```powershell
npm.cmd run dev        # mode dev hot reload
npm.cmd run typecheck  # cek TypeScript
npm.cmd run test       # Vitest (6 file, 22 pengujian)
npm.cmd run check      # typecheck + test
npm.cmd run build      # build produksi
npm.cmd run build:win  # build + installer NSIS x64 di dist/
```

Lihat detail teknis di [docs/cinema-studio-architecture.md](docs/cinema-studio-architecture.md).
