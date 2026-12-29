# Arsitektur Akun Muse v3.3.0 — Studio Craft UI

## Konsep Utama
Memadukan alur kerja 3 layar super simpel (`Prompt + Referensi → .ZIP → muse.ai`) dengan sistem desain **Warm Graphite & Warm Alabaster** ([DESIGN.md](../DESIGN.md)) berbasis skill [`no-slop-ui`](../.agents/skills/no-slop-ui/SKILL.md) dan *Operate mode* (`pbakaus/impeccable`) — tanpa gradasi ungu klise, glow, eyebrow labels, kartu bertumpuk, atau grid KPI dekoratif.

## Modul Kunci
- `.agents/skills/no-slop-ui/` — Skill anti-AI-slop dari `LeoStehlik/no-slop-ui` (`SKILL.md`, `banned-patterns.md`, `colour-palettes.md`, `review-checklist.md`).
- `DESIGN.md` — Dokumentasi palet Warm Graphite / Warm Alabaster, radius seragam `8px/12px`, tipografi tunggal, dan pola tata letak.
- `src/renderer/src/index.css` — Design tokens CSS, browser surface polish (`::selection`, `caret-color`, `text-underline-offset`, transisi `140ms ease` yang mati di `.eco-mode`).
- `src/renderer/src/components/Sidebar.tsx` — Sidebar tenang tanpa tombol hero ungu; header ringkas, navigasi `rounded-lg`, daftar akun + tombol `+` di header seksi, footer RAM hening.
- `src/renderer/src/views/CreatePackageView.tsx` — Studio Composer terpadu (`toolbar atas` → `area scroll bersih` → `action bar bawah selalu terlihat`).
- `src/renderer/src/components/TopControlStrip.tsx` — Bar kontrol seragam `rounded-lg` untuk `muse.ai` layar penuh.
- `src/renderer/src/views/ManageView.tsx` — Underline tabs + grup daftar hairline `divide-y` untuk *Akun Muse*, *Riwayat ZIP & Video*, dan *Pengaturan*.
- `src/renderer/src/components/modals/Modal.tsx` & `ProfileModal.tsx` — Modal `rounded-xl`, kontrol seragam `rounded-lg`, tanpa label internal.
- `src/main/db/database.ts`, `src/main/view-manager.ts`, `src/main/ipc-handlers.ts`, `src/main/core/package-builder.ts`, `src/main/core/zip-builder.ts` — Infrastruktur SQLite `SCHEMA_VERSION = 3` (sesi `Muse 1` & `Muse 2` utuh), PKZIP zero-dep, serta auto-inject andal via `waitUntilReadyForInject()`.
