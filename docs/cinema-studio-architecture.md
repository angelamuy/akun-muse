# Arsitektur Akun Muse v3.2.0 — Simple Prompt + References → `.ZIP` → Muse

## Konsep Utama
Menyederhanakan aplikasi menjadi **3 layar ringkas** agar pengguna fokus pada tujuan: menulis prompt alur video + melampirkan bahan referensi multimodal, merakit arsip `.ZIP`, lalu menyerahkannya ke `muse.ai` lewat **native OS drag-and-drop** atau **1-klik auto-inject**.

## Modul Kunci
- `src/shared/types.ts`, `src/shared/schemas.ts`, `src/shared/i18n.ts` — Model ringkas 3 layar (`'create' | 'muse' | 'manage'`), `ProjectReferenceAsset = { mediaId, note }`, `WorkflowProject.promptText`, dan `InjectToMuseResult`.
- `src/shared/workflow-compiler.ts` — `QUICK_PROMPT_EXAMPLES`, `buildProductionKitManifest()` (`00-INSTRUKSI-MUSE.md`, `01-MANIFEST.json`, `assets/ref-XX-*`), dan `pickBestAccountForProject()`.
- `src/main/core/zip-builder.ts` — Writer & reader PKZIP standar zero-dependency (UTF-8 flag `0x0800`, CRC32, `DEFLATE` teks, `STORE` media).
- `src/main/core/package-builder.ts` — Merakit folder terstruktur + kompres atomik `.tmp` → `.zip` di `<mediaRoot>/packages/`.
- `src/main/db/database.ts` — SQLite WAL (`SCHEMA_VERSION = 3`). Memetakan `promptText ↔ story_summary` dan mem-parse `references_json` secara toleran untuk baris v3.1 maupun v3.2 agar akun `Muse 1` & `Muse 2` tetap utuh 100%.
- `src/main/view-manager.ts` — Shortcut `Ctrl+1/2/3`, hibernasi aman, dan `injectZipAndPromptToActiveMuse()` (lampiran `.zip` via `DataTransfer` ≤ 80 MB, pengisian composer `textarea`/`contenteditable`, opsional `autoSend` dengan laporan hasil jujur).
- `src/main/ipc-handlers.ts` & `src/preload/index.ts` — `workflow:start-drag-zip` (`event.sender.startDrag`), `workflow:inject-to-muse`, dan `media:import-paths` via `webUtils.getPathForFile`.
- `src/renderer/src/views/CreatePackageView.tsx` — Halaman utama 3 kartu (Prompt, Drag & Drop Referensi, Rakit `.ZIP` & Buka di Muse).
- `src/renderer/src/components/StudioAssistDock.tsx` — Dock `.ZIP` 276px dengan kartu draggable & tombol 1-klik `Masukkan ZIP & Instruksi`.
- `src/renderer/src/views/ManageView.tsx` — Tab `Akun Muse`, `Riwayat ZIP & Video` (filter `assetKind === 'output'`), dan `Pengaturan`.
