# Akun Muse v3.3.0 — Studio Craft UI (`Prompt & Referensi → .ZIP → muse.ai`)

Aplikasi desktop **Windows 10/11 (x64)** bergaya operasional tenang (**Warm Graphite & Warm Alabaster**, bebas *AI slop*) untuk menggabungkan **prompt alur video lengkap (0% → 100%)** dan **bahan referensi multimodal** (gambar, video, audio) menjadi satu file **`.ZIP`**, lalu langsung mengirimkannya ke akun **`muse.ai`** Anda (`Muse 1`, `Muse 2`, dst.).

> Sistem desain terdokumentasi di [DESIGN.md](DESIGN.md) dan mengacu pada skill anti-AI-slop [`LeoStehlik/no-slop-ui`](.agents/skills/no-slop-ui/SKILL.md).

---

## Alur Kerja 3 Halaman

1. **Buat Paket (`Ctrl+1`)** — Studio Composer terpadu:
   - Toolbar atas bersih untuk memilih paket, membuat paket baru, atau menghapus.
   - Area tengah terbuka tanpa kartu bertumpuk untuk judul, **Prompt Alur Video**, dan **Bahan Referensi** (drag & drop atau pilih file).
   - Action bar bawah yang selalu terlihat di `1366 × 768` dengan pemilih akun, opsi *Langsung kirim otomatis*, dan tombol utama **`Buat ZIP & Buka di Muse →`**.
2. **Layar Muse (`Ctrl+2`)**
   - Menampilkan halaman resmi `muse.ai` **layar penuh** dengan top control strip seragam (`rounded-lg`), indikator akun, zoom, *Tahan Render*, dan *Akun Limit*.
3. **Akun & Paket (`Ctrl+3`)**
   - **Underline tabs** dengan daftar baris hairline `divide-y`: *Akun Muse*, *Riwayat ZIP & Video* (arsip `.ZIP` draggable + pemutar video `muse-vault://media/<id>`), dan *Pengaturan*.

---

## Ketahanan Data & Keamanan

- **Akun tetap utuh saat pembaruan:** Seluruh data persisten tetap berada di `%LOCALAPPDATA%\Akun Muse\v2` (`deleteAppDataOnUninstall: false`, `SCHEMA_VERSION = 3`).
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
