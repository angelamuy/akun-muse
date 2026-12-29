# Arsitektur Akun Muse v3.1.0 — Guided Workflow & `.ZIP` Production Kit

## Konsep Utama
Mengubah studio 1 halaman yang padat menjadi **5 langkah produksi terpandu** yang menghasilkan satu **paket `.ZIP` mandiri** berisi seluruh alur video dari `0%` sampai `100%` beserta file referensinya — sehingga pengguna tinggal menyerahkan 1 file `.ZIP` + 1 pesan instruksi singkat ke akun `muse.ai` mereka.

## Modul Kunci
- `src/shared/workflow-templates.ts` — 5 template alur cerita 3–4 babak lengkap (`commercial_arc`, `short_film_arc`, `viral_reels_916`, `character_showcase`, `docu_narrative`).
- `src/shared/workflow-compiler.ts` — `buildProductionKitManifest()` menghasilkan `00-INSTRUKSI-UTAMA-MUSE.md`, `01-STORYBOARD-TIMELINE.json`, `02-PROMPT-PER-ADEGAN.txt`, dan pesan handoff siap kirim, plus `pickBestAccountForProject()`.
- `src/main/core/zip-builder.ts` — Writer & reader PKZIP standar zero-dependency (UTF-8 flag `0x0800`, CRC32, `DEFLATE` untuk teks, `STORE` untuk media biner).
- `src/main/core/package-builder.ts` — Merakit folder terstruktur + kompres atomik `.tmp` → `.zip` di `<mediaRoot>/packages/`.
- `src/main/db/database.ts` — SQLite WAL (`SCHEMA_VERSION = 3`) dengan migrasi non-destruktif dari v1/v2 (menjaga seluruh `profiles` & sesi login di `%LOCALAPPDATA%\Akun Muse\v2`).
- `src/renderer/src/views/GuidedWorkflowView.tsx` — UI 5 langkah terpandu dengan bottom navigation & preview isi ZIP.
- `src/renderer/src/components/StudioAssistDock.tsx` — Dock Serah-Terima ZIP 3 langkah di sisi kiri layar `muse.ai`.
- `src/renderer/src/views/PackagesVaultView.tsx` — Daftar paket `.ZIP` siap kirim dan Galeri video/referensi (`muse-vault://media/<id>`).
