# Arsitektur Akun Muse v3.0.0 — Cinema Studio (Jalur C)

## Mengapa Jalur C (Assisted Cinema Studio)?

1. **Memakai akun `muse.ai` yang sudah login** — tanpa biaya API tambahan terpisah.
2. **Risiko ban minimal** — tidak ada bot otomatis, tidak ada penembakan endpoint internal web, dan tidak ada penyalinan/proxying cookie lintas akun. Pengguna tetap menekan `Ctrl+V` dan mengklik **Generate** sendiri secara normal di halaman resmi `muse.ai`.
3. **Produktivitas ala Higgsfield** — seluruh kontrol sinematik (20 preset gerakan kamera, kecepatan, framing, angles, 6 kamera film/digital, focal length, aperture, 8 preset pencahayaan, atmosfer, audio native, timeline multi-beat `5–30d`, dan referensi `@Image1`/`@Video1`/`@Audio1`) dikompilasi deterministik menjadi prompt Muse Video 2 yang presisi.

## Komponen Utama

- `src/shared/cinema-catalog.ts` — Katalog preset kamera, lensa, pencahayaan, atmosfer, audio, dan 5 template sinematik siap pakai.
- `src/shared/cinema-compiler.ts` — Kompilator murni `compileMusePrompt()` + logika ketersediaan & pemilihan akun pintar `pickBestAccountForShot()`.
- `src/main/db/database.ts` — SQLite WAL (`node:sqlite`, `SCHEMA_VERSION = 2`) dengan migrasi non-destruktif dari skema v1 (mempertahankan seluruh `profiles` & sesi login di `%LOCALAPPDATA%\Akun Muse\v2`).
- `src/main/index.ts` — Registrasi skema `muse-vault://media/<id>` untuk streaming `<video>` / `<img>` / `<audio>` yang aman di renderer, plus auto-link video hasil unduhan Muse ke shot yang sedang aktif.
- `src/main/view-manager.ts` — Pool `WebContentsView` dengan perlindungan `isRendering` (akun yang sedang render tetap hidup saat Anda menyiapkan shot berikutnya di akun lain).
- `src/renderer/src/views/CinemaStudioView.tsx` — Studio 3 kolom (Storyboard, Visual Director Controls, Live Prompt Compiler + Account Launcher).
- `src/renderer/src/components/StudioAssistDock.tsx` — Panel samping non-overlapping di layar Muse untuk salin prompt 1-klik, salin path referensi, ubah status shot, dan pindah ke akun siap berikutnya.
- `src/renderer/src/views/MediaVaultView.tsx` — Galeri & brankas aset lokal (`Hasil Muse` & `Referensi`).
- `src/renderer/src/views/AccountsSystemView.tsx` — Manajemen akun, cooldown cepat, tema, folder Galeri, performa, dan cadangan terenkripsi.
