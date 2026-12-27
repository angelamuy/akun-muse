# MASTER PRD & ARCHITECTURAL BLUEPRINT: AKUN MUSE

**Dokumen Spesifikasi Produk, Arsitektur Teknis, & Panduan Eksekusi End-to-End untuk AI Coding Agent (Cursor / Windsurf / Claude Code / Cline)**

> **AI AGENT EXECUTION DIRECTIVE (WAJIB DIPATUHI):**
> Dokumen ini adalah *Single Source of Truth* untuk membangun aplikasi desktop **Akun Muse** dari nol hingga installer Windows (`.exe`) siap pakai.
> 1. **Fokus MVP Ramping (Zero Scope Creep):** Bangun hanya fitur yang tertulis di dokumen ini. **Jangan** menambahkan Proxy Vault, Split View, App Lock PIN, atau SQLite (`better-sqlite3`).
> 2. **Zero Native C++ Dependencies:** Gunakan penyimpanan **JSON terstruktur dengan *Atomic Write*** (`fs/promises` + temp file + rename) agar `npm install` dan `electron-builder` di Windows 10 berjalan mulus tanpa error `node-gyp` atau Visual Studio Build Tools.
> 3. **Standar Keamanan & Rendering Electron Ketat:** Wajib gunakan `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` pada Renderer. **Dilarang** menggunakan `<webview>`, `BrowserView` (usang), atau `<iframe>` untuk memuat `muse.ai`; wajib gunakan **`WebContentsView`**.
> 4. **Eksekusi Bertahap & Terverifikasi:** Kerjakan berurutan dari Fase 1 hingga Fase 4. Jalankan `npm run typecheck` dan uji fungsional sebelum melangkah ke fase berikutnya.

---

## 1. Ringkasan Eksekutif & Tujuan Produk

**Akun Muse** adalah aplikasi desktop ringan khusus **Windows 10/11** yang dirancang sebagai ruang kerja *multi-account* terisolasi khusus untuk layanan **`muse.ai`**. Aplikasi ini memungkinkan pengguna mengelola **5–15 akun `muse.ai`** secara bersamaan dalam satu jendela tunggal tanpa perlu *login–logout* berulang kali.

### Tujuan Utama (Realistis & Terukur)
1. **Isolasi Sesi Mutlak:** Setiap akun berjalan pada partisi penyimpanan Chromium terpisah (`persist:profile_<uuid>`), sehingga *cookie*, *LocalStorage*, *IndexedDB*, dan *Cache* antar-akun tidak pernah bercampur.
2. **Alur Kerja Super Cepat:** Tambah akun baru dalam 1 klik (langsung mengarah ke `https://muse.ai`), berpindah antar-akun secara instan, dan pantau kapan terakhir kali tiap akun dibuka (*"Dibuka 3 menit yang lalu"*).
3. **Ramah Laptop RAM 8 GB:** Menerapkan *Lazy Startup* (hanya memuat akun terakhir yang aktif saat aplikasi dibuka) dan *Auto-Hibernate* (menidurkan akun yang diam terlalu lama untuk membebaskan RAM).
4. **Antarmuka Modern Minimalis:** Gaya desain bersih setara *Linear/Arc* (Light & Dark Mode) yang memberi ruang tampilan maksimal untuk halaman `muse.ai`.

---

## 2. Alur Kerja Pengguna Utama (*User Flows*)

1. **First Run (Pertama Kali Dibuka):** Aplikasi terbuka dengan *empty state* bersih dan tombol utama `+ Tambah Akun Muse`.
2. **Menambah Akun Baru:** Pengguna klik `+ Tambah Akun` → isi Nama Akun (misal: `nano`, `taspromo`, `fajar`, `nh 15`), pilih warna avatar/inisial, dan (opsional) pilih Folder → sistem otomatis membuat profil dengan target URL `https://muse.ai` dan partisi sesi terisolasi → profil langsung terbuka di panel kanan.
3. **Login Manual & OAuth Terisolasi:** Pengguna *login* secara manual di halaman `muse.ai` (termasuk jika menggunakan tombol *Continue with Google/Apple*). Jika situs membuka *popup* OAuth, sistem mencegatnya via `setWindowOpenHandler` dan membukanya di jendela *popup* yang mewarisi partisi sesi profil tersebut. Setelah *login* berhasil, sesi tersimpan permanen.
4. **Berpindah Akun:** Pengguna mengklik kartu akun di sidebar (atau menekan `Ctrl + 1` s.d. `Ctrl + 9`). Jika akun sedang *Sleeping*, `WebContentsView` dibangunkan ke URL terakhir (`lastUrl`). Indikator waktu diperbarui menjadi *"Sedang aktif"*.
5. **Hibernasi & Penghematan RAM:** Akun yang tidak dibuka selama X menit (default: **30 menit**, ramah untuk 5–15 akun) otomatis disimpan URL terakhirnya lalu `WebContentsView`-nya dihancurkan untuk membebaskan RAM, ditandai ikon tidur (`Zz`) di sidebar.

---

## 3. Spesifikasi Fitur (MVP Ramping)

### 3.1. Sidebar Akun & Organisasi
* **Kartu Profil Minimalis:**
  * Avatar lingkaran berwarna dengan inisial 1–2 huruf (otomatis diambil dari nama akun, bisa diubah).
  * Nama akun.
  * **Status Waktu Relatif Live:** Teks halus di bawah nama (misal: *"Sedang aktif"*, *"Dibuka 3 menit yang lalu"*, *"Dibuka 18 jam yang lalu"*) yang diperbarui otomatis setiap 30 detik.
  * **Indikator Status:** Garis aksen aktif di sisi kiri/bingkai kartu, ikon bulan (`Zz`) saat *Sleeping*, dan titik merah jika halaman *crash*.
  * **Menu Konteks (`⋮` atau Klik Kanan):** Muat Ulang (*Reload*), Muat Ulang Keras (*Hard Reload*), Tidurkan Akun (*Hibernate*), Bersihkan Cache Saja (tanpa *logout*), Edit Profil, Pindah Folder, Hapus Profil.
* **Organisasi Dasar:**
  * **Folder (*Collapsible*):** Pengguna dapat membuat folder sederhana (misal: *Utama*, *Promo*, *Arsip*) untuk mengelompokkan akun.
  * **Pin ke Atas:** Menyematkan akun prioritas di bagian atas daftar.
  * **Pencarian Cepat di Sidebar:** Input filter instan untuk menyaring akun berdasarkan nama.
  * **Mode Sidebar Compact:** Tombol untuk mengecilkan sidebar menjadi kolom ikon saja agar area `muse.ai` makin luas.

### 3.2. Bilah Kontrol Atas (*Top Control Strip*)
* Bilah tipis (36px) tepat di atas viewport `muse.ai`:
  * Tombol navigasi: **Back**, **Forward**, **Reload**, **Home (`muse.ai`)**.
  * Tampilan URL aktif (hanya-baca / indikator HTTPS) + tombol salin URL.
  * Indikator Zoom (`-` / `100%` / `+`).
  * Tombol **Tidurkan Akun Lain** (membebaskan RAM instan) dan **Toggle Tema (Light/Dark)**.

### 3.3. Isolasi Sesi & Higiene Browser (Tanpa Proxy)
* **Partisi Terpisah:** Setiap profil menggunakan `session.fromPartition('persist:profile_' + profile.id)`.
* **Identitas Browser Bersih (*Clean User-Agent*):** Menghapus token `Electron/x.y.z` dan nama aplikasi dari *User-Agent* bawaan agar persis mengikuti format Desktop Chrome sesuai versi Chromium aktual di Electron. Ini mencegah penolakan *"Unsupported Browser"* saat *login* `muse.ai` atau Google OAuth.
* **Penanganan OAuth Popup:** `setWindowOpenHandler` mengizinkan *popup* autentikasi (seperti `accounts.google.com`, `appleid.apple.com`, atau domain `muse.ai`) terbuka dalam jendela anak berukuran rapi (500×680) dengan `webPreferences.session` yang **sama persis** dengan profil aktif. Tautan eksternal lain di luar `muse.ai` dan domain auth dibuka di browser default Windows (`shell.openExternal`).
* **Pembersihan Total saat Hapus Akun:** Menghapus profil akan menghancurkan `WebContentsView`, memanggil `session.clearStorageData()` & `clearCache()`, lalu menghapus direktori partisi fisik terkait dari disk.

### 3.4. Pengelolaan RAM & Keandalan
* **Lazy Startup:** Saat aplikasi dibuka, hanya profil terakhir yang aktif yang dimuat. Profil lain tetap dalam status *Dormant/Sleeping* (0 MB RAM).
* **Auto-Hibernate Longgar:** Timer berjalan di `Main Process` setiap 60 detik. Profil yang diam melebihi batas waktu (`defaultHibernateMinutes`, default 30 menit) dan tidak sedang tampil akan dihibernasikan.
* **Batas Profil Aktif Serentak (*LRU Cap*):** Default maksimal **5 profil** hidup bersamaan di memori (dapat diubah 2–15 di Pengaturan). Jika membuka profil ke-6, profil tidak aktif yang paling lama diam otomatis ditidurkan.
* **Crash Recovery per Profil:** Jika `render-process-gone` terjadi pada satu profil, hanya area profil tersebut yang menampilkan kartu pemulihan (*"Halaman terhenti — Klik untuk muat ulang"*); akun lain tetap aman.

---

## 4. Desain UI/UX (Modern Minimalis — Linear / Arc Style)

### 4.1. Wireframe Tata Letak (ASCII)

```text
+--------------------------------------------------------------------------------------+
|  Akun Muse                                                       [ - ]  [ □ ]  [ × ] |
+-------------------------+------------------------------------------------------------+
|  AKUN MUSE        [ + ] | [←][→][↻][⌂]  https://muse.ai/app      [100%] [Zz] [◐] [⚙] |
|  [🔍 Cari akun...] [≡]  +------------------------------------------------------------+
|-------------------------|                                                            |
| ▼ Utama             (3) |                                                            |
|  +-------------------+  |                                                            |
|  | (N) nano        ⋮ |  |                                                            |
|  |  Dibuka 18j lalu  |  |                                                            |
|  +-------------------+  |                   NATIVE WebContentsView                   |
|  +-------------------+  |                      (https://muse.ai)                     |
|  | (T) taspromo    ⋮ |  |                                                            |
|  |  Dibuka 7m lalu   |  |            * Setiap profil terisolasi penuh                |
|  +-------------------+  |              di partisi Chromium masing-masing.            |
|  ╔═══════════════════╗  |                                                            |
|  ║ (F) fajar       ⋮ ║  |                                                            |
|  ║  ● Sedang aktif   ║  |                                                            |
|  ╚═══════════════════╝  |                                                            |
|                         |                                                            |
| ▼ Seri NH           (2) |                                                            |
|  +-------------------+  |                                                            |
|  | (15) nh 15   Zz ⋮ |  |                                                            |
|  |  Dibuka 18j lalu  |  |                                                            |
|  +-------------------+  |                                                            |
|  +-------------------+  |                                                            |
|  | (13) nh 13   Zz ⋮ |  |                                                            |
|  |  Dibuka 18j lalu  |  |                                                            |
|  +-------------------+  |                                                            |
|-------------------------|                                                            |
|  3 aktif • 2 tidur      |                                                            |
+-------------------------+------------------------------------------------------------+
```

### 4.2. Token Desain Visual
* **Tipografi:** `Inter` atau `Segoe UI Variable` (native Windows 10/11 yang sangat tajam).
* **Palet Warna:**
  * **Light Mode:** Background `#FFFFFF`, Sidebar `#F8FAFC`, Card Hover `#F1F5F9`, Active Card `#EEF2FF`, Border `#E2E8F0`, Text Primary `#0F172A`, Text Muted `#64748B`.
  * **Dark Mode:** Background `#09090B`, Sidebar `#111113`, Card Hover `#18181B`, Active Card `#1E1B4B`, Border `#27272A`, Text Primary `#FAFAFA`, Text Muted `#A1A1AA`.
  * **Aksen:** Indigo `#6366F1` (aktif), Emerald `#10B981` (indikator aktif/online), Slate `#71717A` (tidur), Rose `#F43F5E` (hapus/error).
* **Pintasan Keyboard Windows:**
  * `Ctrl + 1` s.d. `Ctrl + 9`: Pindah cepat ke akun urutan 1–9.
  * `Ctrl + N`: Tambah akun baru.
  * `Ctrl + B`: Toggle sidebar normal / *compact*.
  * `Ctrl + R` / `Ctrl + Shift + R`: Reload / Hard Reload akun aktif.
  * `Ctrl + Shift + H`: Tidurkan semua akun tidak aktif.

---

## 5. Arsitektur Teknis & Stack

### 5.1. Stack Teknologi (Anti-Gagal Build di Windows 10)
* **Runtime & Build:** Electron (versi stabil terbaru dengan `WebContentsView`) + `electron-vite` + TypeScript (`strict: true`).
* **UI Shell:** React + Tailwind CSS + `lucide-react` + Zustand.
* **Validasi Data:** `zod` (validasi seluruh IPC dan file JSON saat dibaca/ditulis).
* **Penyimpanan Lokal:** JSON terstruktur (`%APPDATA%/Akun Muse/workspace-data.json`) dengan utilitas **Atomic Write** (tulis ke `workspace-data.json.tmp` lalu `fs.rename()` ke `workspace-data.json` agar file tidak pernah korup jika listrik mati atau aplikasi tertutup paksa).
* **Packaging Windows:** `electron-builder` menghasilkan installer NSIS (`Akun-Muse-Setup.exe`) untuk Windows 10/11 `x64`.

### 5.2. Solusi Kritis Electron (Wajib Diimplementasikan)
1. **Sinkronisasi Bounds Viewport:** Renderer memasang `ResizeObserver` pada elemen DOM `#muse-viewport`. Setiap perubahan posisi/ukuran mengirimkan koordinat bulat (`Math.round`) ke Main via IPC `view:sync-bounds`, lalu Main memanggil `activeView.setBounds(rect)`.
2. **Overlay Bridge untuk Modal & Dropdown:** Karena `WebContentsView` selalu berada di atas lapisan DOM HTML, setiap kali modal (Tambah Akun, Edit Akun, Pengaturan, Konfirmasi Hapus) terbuka, Renderer memanggil `view:set-overlay-mode(true)`. Main menyembunyikan sementara `WebContentsView` (opsional: mengirim tangkapan layar via `capturePage()` sebagai latar belakang blur di Renderer) sehingga modal selalu terlihat bersih dan bisa diklik.
3. **Single Instance Lock:** Panggil `app.requestSingleInstanceLock()` di `src/main/index.ts` agar tidak terjadi dua jendela aplikasi menulis file JSON secara bersamaan.

### 5.3. Struktur Folder Proyek

```text
akun-muse/
├── electron.vite.config.ts
├── electron-builder.yml
├── package.json
├── tsconfig.json
└── src/
    ├── shared/
    │   ├── types.ts                # Tipe data Profile, Folder, AppSettings, RuntimeState
    │   ├── schemas.ts              # Validasi Zod untuk JSON storage & payload IPC
    │   └── constants.ts            # DEFAULT_MUSE_URL = 'https://muse.ai', warna avatar
    ├── main/
    │   ├── index.ts                # Entry point, single-instance lock, lifecycle
    │   ├── store-manager.ts        # Read/Write JSON dengan Atomic Write + auto-recovery
    │   ├── window-manager.ts       # Main BrowserWindow (Windows 10 optimized)
    │   ├── view-manager.ts         # WebContentsView pool, bounds sync, overlay bridge, OAuth popup
    │   ├── session-manager.ts      # Partisi sesi, Clean UA, clearCacheOnly, purgePartition
    │   ├── hibernate-manager.ts    # Timer auto-hibernate & LRU active pool cap
    │   └── ipc-handlers.ts         # Registrasi seluruh kanal IPC tervalidasi Zod
    ├── preload/
    │   └── index.ts                # contextBridge API (window.akunMuse)
    └── renderer/
        ├── index.html
        └── src/
            ├── main.tsx
            ├── App.tsx
            ├── index.css           # Tailwind + variabel warna Light/Dark
            ├── store/
            │   └── useAppStore.ts  # State UI & sinkronisasi data dari Main
            ├── hooks/
            │   ├── useRelativeTime.ts
            │   ├── useViewportSync.ts
            │   └── useShortcuts.ts
            └── components/
                ├── Sidebar.tsx
                ├── ProfileCard.tsx
                ├── TopControlStrip.tsx
                ├── ProfileModal.tsx
                ├── FolderModal.tsx
                ├── SettingsModal.tsx
                ├── EmptyState.tsx
                └── CrashRecoveryOverlay.tsx
```

---

## 6. Skema Penyimpanan JSON (`workspace-data.json`)

```typescript
export interface WorkspaceData {
  schemaVersion: 1;
  lastActiveProfileId: string | null;
  settings: {
    theme: 'light' | 'dark' | 'system';
    sidebarCompact: boolean;
    defaultHibernateMinutes: number; // Default: 30
    maxActiveViews: number;          // Default: 5
    baseUrl: string;                 // Default: 'https://muse.ai'
  };
  folders: Array<{
    id: string;                      // UUID v4
    name: string;
    isCollapsed: boolean;
    sortOrder: number;
    createdAt: number;
  }>;
  profiles: Array<{
    id: string;                      // UUID v4 -> partisi: `persist:profile_${id}`
    folderId: string | null;
    name: string;
    avatarText: string;              // 1-2 karakter inisial
    avatarColor: string;             // Hex color
    lastUrl: string;                 // Default: 'https://muse.ai'
    zoomFactor: number;              // Default: 1.0
    isPinned: boolean;
    sortOrder: number;
    lastOpenedAt: number | null;     // Unix epoch ms
    createdAt: number;
    updatedAt: number;
  }>;
}
```

> **Penanganan File Korup:** Jika `workspace-data.json` gagal di-parse saat startup, `store-manager.ts` menyalin file rusak ke `workspace-data.corrupt.<timestamp>.json` lalu membuat data awal baru yang valid agar aplikasi tidak pernah gagal dibuka.

---

## 7. Kontrak IPC (`window.akunMuse`)

```typescript
export interface AkunMuseAPI {
  workspace: {
    getAll: () => Promise<{ data: WorkspaceData; runtime: Record<string, ProfileRuntimeStatus> }>;
    updateSettings: (patch: Partial<WorkspaceData['settings']>) => Promise<WorkspaceData['settings']>;
  };
  profiles: {
    create: (input: { name: string; avatarText: string; avatarColor: string; folderId: string | null }) => Promise<Profile>;
    update: (id: string, patch: Partial<Pick<Profile, 'name' | 'avatarText' | 'avatarColor' | 'folderId' | 'isPinned' | 'sortOrder'>>) => Promise<Profile>;
    delete: (id: string) => Promise<void>; // Hancurkan view + hapus partisi fisik
    clearCacheOnly: (id: string) => Promise<void>; // Hapus cache tanpa logout
  };
  folders: {
    create: (name: string) => Promise<Folder>;
    update: (id: string, patch: Partial<Pick<Folder, 'name' | 'isCollapsed' | 'sortOrder'>>) => Promise<Folder>;
    delete: (id: string) => Promise<void>; // Profil di dalamnya pindah ke root (folderId = null)
  };
  view: {
    activate: (profileId: string) => Promise<void>;
    syncBounds: (bounds: { x: number; y: number; width: number; height: number } | null) => Promise<void>;
    setOverlayMode: (active: boolean) => Promise<{ snapshotDataUrl?: string }>;
    navigate: (action: 'back' | 'forward' | 'reload' | 'hard-reload' | 'home') => Promise<void>;
    setZoom: (zoomFactor: number) => Promise<void>;
    hibernate: (profileId: string) => Promise<void>;
    hibernateAllInactive: () => Promise<{ count: number }>;
  };
  events: {
    onRuntimeUpdate: (cb: (payload: { profileId: string; status: ProfileRuntimeStatus }) => void) => () => void;
  };
}

export interface ProfileRuntimeStatus {
  state: 'sleeping' | 'loading' | 'active' | 'crashed';
  currentUrl: string;
  canGoBack: boolean;
  canGoForward: boolean;
  lastOpenedAt: number | null;
}
```

---

## 8. Roadmap Implementasi & Verifikasi (4 Fase)

### Fase 1: Fondasi Proyek, JSON Atomic Store, & Mesin `WebContentsView`
* **Tugas:**
  * Inisialisasi proyek `electron-vite` (React + TypeScript strict + Tailwind CSS + `zod` + `lucide-react` + `zustand`).
  * Implementasi `store-manager.ts` (JSON atomic write + validasi Zod) dan `session-manager.ts` (partisi terpisah + Clean User-Agent).
  * Implementasi `window-manager.ts`, `view-manager.ts` (bounds sync + Overlay Snapshot Bridge), dan `ipc-handlers.ts`.
* **Verifikasi (DoD):**
  * `npm run typecheck` lulus tanpa error.
  * Aplikasi terbuka di Windows 10, dapat membuat 2 profil, dan memuat `https://muse.ai` di dalam `WebContentsView` secara terpisah.

### Fase 2: UI Minimalis, Sidebar Akun, Folder, & OAuth Popup
* **Tugas:**
  * Bangun komponen UI lengkap: `Sidebar`, `ProfileCard` (avatar inisial, waktu relatif *"Dibuka X menit lalu"* live, status aktif/tidur, menu `⋮`), `TopControlStrip`, `ProfileModal`, `FolderModal`, `EmptyState`.
  * Implementasi `setWindowOpenHandler` untuk *popup* OAuth terisolasi per sesi profil + pembukaan link eksternal di browser Windows.
  * Implementasi pencarian cepat di sidebar, *Pin*, *Compact Sidebar*, dan Light/Dark Mode.
* **Verifikasi (DoD):**
  * Login dengan 2 akun `muse.ai` berbeda (termasuk lewat *popup* OAuth jika dipakai), tutup aplikasi, buka lagi, dan kedua sesi tetap *login* tanpa saling bertukar.
  * Modal Tambah/Edit Akun tampil bersih di atas `WebContentsView` tanpa terpotong.

### Fase 3: Optimasi RAM (*Auto-Hibernate* & *LRU Cap*) & Crash Recovery
* **Tugas:**
  * Implementasi `hibernate-manager.ts`: *Lazy Startup*, timer *Auto-Hibernate* (default 30 menit), *LRU Active Pool Cap* (default 5 akun aktif), dan tombol manual *Tidurkan Akun* / *Tidurkan Semua Tidak Aktif*.
  * Implementasi `CrashRecoveryOverlay` saat `render-process-gone`, fitur *Clear Cache Only*, dan penghapusan partisi fisik saat profil dihapus.
  * Implementasi `SettingsModal` (atur waktu hibernasi, batas akun aktif, tema) dan *keyboard shortcuts* (`Ctrl + 1–9`, `Ctrl + N`, `Ctrl + B`, `Ctrl + R`, `Ctrl + Shift + H`).
* **Verifikasi (DoD):**
  * Saat membuka 7 profil secara bergantian dengan batas `maxActiveViews = 5`, 2 profil terlama otomatis berubah status menjadi *Sleeping* (`Zz`).
  * Menghapus profil membersihkan direktori partisinya dari `%APPDATA%/Akun Muse/Partitions/`.

### Fase 4: Poles Akhir, Unit Test Ringan, & Build Installer Windows (`.exe`)
* **Tugas:**
  * Tambahkan unit test ringan (Vitest) untuk `store-manager.ts` (atomic write & recovery file korup) dan logika LRU hibernasi.
  * Konfigurasi `electron-builder.yml` khusus target Windows 10/11 `x64` (`nsis` installer).
  * Uji hasil build produksi (bukan hanya `npm run dev`).
* **Verifikasi (DoD):**
  * `npm run typecheck`, `npm run test`, dan `npm run build:win` seluruhnya lulus tanpa error.
  * File installer `.exe` berhasil dipasang dan dijalankan normal di Windows 10.

---

## 9. Perintah Memulai untuk AI Coding Agent

> **INSTRUKSI AWAL EKSEKUSI:**
> 1. Konfirmasi secara ringkas bahwa seluruh aturan di *Execution Directive* (khusus `muse.ai`, Windows 10, JSON Atomic Write tanpa SQLite, `WebContentsView`, MVP ramping) telah dipahami.
> 2. Langsung mulai **Fase 1** dengan membuat struktur proyek, `package.json`, konfigurasi `electron-vite` + Tailwind + TypeScript, `store-manager.ts`, `session-manager.ts`, dan `view-manager.ts`.
> 3. Setelah setiap fase selesai, jalankan `npm run typecheck` dan laporkan ringkasan file yang dibuat beserta status kesiapan ke fase berikutnya.