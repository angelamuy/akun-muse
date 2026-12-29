# Arsitektur Akun Muse v3.2.1 — Simple Prompt + References → `.ZIP` → Muse

## Konsep Utama
Menyederhanakan aplikasi menjadi **3 layar lapang tanpa clutter**: menulis prompt alur video + melampirkan bahan referensi multimodal, lalu 1-klik merakit arsip `.ZIP` dan membukanya langsung di `muse.ai` layar penuh dengan auto-inject yang menunggu halaman siap.

## Modul Kunci
- `src/shared/types.ts`, `src/shared/schemas.ts`, `src/shared/i18n.ts` — Model ringkas 3 layar (`'create' | 'muse' | 'manage'`), `ProjectReferenceAsset = { mediaId, note }`, `WorkflowProject.promptText`, dan `InjectToMuseResult`.
- `src/shared/workflow-compiler.ts` — `buildProductionKitManifest()` (`00-INSTRUKSI-MUSE.md`, `01-MANIFEST.json`, `assets/ref-XX-*`), dan `pickBestAccountForProject()`.
- `src/main/core/zip-builder.ts` — Writer & reader PKZIP standar zero-dependency (UTF-8 flag `0x0800`, CRC32, `DEFLATE` teks, `STORE` media).
- `src/main/core/package-builder.ts` — Merakit folder terstruktur + kompres atomik `.tmp` → `.zip` di `<mediaRoot>/packages/`.
- `src/main/db/database.ts` — SQLite WAL (`SCHEMA_VERSION = 3`). Memetakan `promptText ↔ story_summary` dan mem-parse `references_json` secara toleran untuk baris v3.1 maupun v3.2 agar akun `Muse 1` & `Muse 2` tetap utuh 100%.
- `src/main/view-manager.ts` — Shortcut `Ctrl+1/2/3`, hibernasi aman, `waitUntilReadyForInject()`, dan `injectZipAndPromptToActiveMuse()` (lampiran `.zip` via `DataTransfer` ≤ 80 MB, pengisian composer `textarea`/`contenteditable`, opsional `autoSend` dengan laporan hasil jujur).
- `src/main/ipc-handlers.ts` & `src/preload/index.ts` — `workflow:start-drag-zip` (`event.sender.startDrag`), `workflow:inject-to-muse`, `workflow:launch-in-muse`, dan `media:import-paths` via `webUtils.getPathForFile`.
- `src/renderer/src/views/CreatePackageView.tsx` — Halaman utama 3 kartu bersih (Prompt, Drag & Drop Referensi, Kirim ke Muse).
- `src/renderer/src/views/ManageView.tsx` — Tab `Akun Muse`, `Riwayat ZIP & Video` (kartu `.ZIP` draggable & filter `assetKind === 'output'`), dan `Pengaturan`.
