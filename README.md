# Akun Muse

Aplikasi desktop **Windows 10/11** untuk mengelola banyak akun **muse.ai** secara bersamaan dalam satu jendela. Setiap akun berjalan pada sesi Chromium yang **terisolasi penuh** — cookie, login, dan datanya tidak pernah bercampur antar akun.

> Login sekali di tiap akun, dan akun tersebut tetap masuk selamanya.

---

## ✨ Fitur Utama

| Fitur | Penjelasan |
| --- | --- |
| **Isolasi sesi mutlak** | Tiap profil memakai partisi `persist:profile_<uuid>` sendiri. Cookie, LocalStorage, IndexedDB, dan cache tidak terbagi dengan akun lain. |
| **Tambah akun 1 klik** | Profil baru langsung membuka `https://muse.ai` di panel kanan. |
| **Hemat RAM (hibernasi)** | Akun yang tidak dipakai otomatis "ditidurkan" setelah 30 menit (bisa diatur). Maksimal 5 akun aktif serentak di memori (bisa diatur). |
| **OAuth popup terisolasi** | Login via Google/Apple membuka popup pada sesi akun yang sama — aman dan tidak saling mengganggu. |
| **Pemulihan crash per akun** | Jika satu halaman terhenti, akun lain tetap aman. Tinggal klik "Muat Ulang". |
| **Folder, pin & pencarian** | Atur akun dalam folder, sematkan favorit di atas, cari cepat lewat kotak pencarian. |
| **Tema Terang / Gelap / Sistem** | Ikuti preferensi Windows atau atur manual. |

---

## 🚀 Cara Menjalankan

### Pengguna umum

1. Jalankan installer **`dist\Akun-Muse-Setup-1.0.0.exe`** → Next → Install → Finish.
2. Buka **Akun Muse** dari Start Menu / desktop.
3. Selesai — tidak perlu konfigurasi apa pun.

Alternatif tanpa install: jalankan `dist\win-unpacked\Akun Muse.exe`.

### Pengembang

```powershell
npm install        # sekali saja
npm run dev        # jalankan dengan hot-reload
npm run test       # unit test (Vitest)
npm run typecheck  # cek TypeScript
npm run build:win  # buat installer NSIS di dist/
```

---

## 📖 Panduan Penggunaan

### 1. Tambah akun pertama

1. Di layar kosong, klik **"Tambah Akun Muse"** (atau tekan `Ctrl+N`, atau tombol **+** di kiri atas).
2. Isi **Nama Akun** (mis. `nano`, `taspromo`). Inisial dan warna avatar terbentuk otomatis dari nama — bisa diganti manual.
3. (Opsional) pilih **Folder** untuk mengelompokkannya.
4. Klik **"Tambah & Buka"** → muse.ai terbuka di panel kanan.
5. **Login seperti biasa.** Setelah itu akun tetap masuk selamanya.

Ulangi langkah yang sama untuk menambah akun kedua, ketiga, dan seterusnya. Pindah antar akun cukup dengan mengklik kartu akun di sidebar.

### 2. Mengenal tampilan

```
┌──────────────┬──────────────────────────────────────────────┐
│  SIDEBAR     │  ← → ⟳ 🏠   https://muse.ai  🔍 - 100% + Zz 🌙 │  ← bilah atas
│              ├──────────────────────────────────────────────┤
│  [ + ] [📁+] │                                              │
│  🔍 Cari...  │                                              │
│  ──────────  │           HALAMAN muse.ai                     │
│  ● nano      │           (akun yang sedang aktif)            │
│  Zz taspromo │                                              │
│  📁 Kantor   │                                              │
│  📁 Pribadi  │                                              │
│  ──────────  │                                              │
│  1 aktif ⚙  │                                              │
└──────────────┴──────────────────────────────────────────────┘
```

**Sidebar (kiri):**
- **+** — tambah akun baru · **📁+** — buat folder baru · **kotak cari** — cari akun berdasar nama.
- **Kartu akun** — klik untuk berpindah akun. Klik kanan (atau tombol **⋮**) untuk menu lengkap.
- Indikator status pada kartu:
  - 🟢 **titik hijau** — akun sedang aktif/dibuka.
  - **Zz** — akun tidur, RAM dibebaskan. Klik kartu untuk membangunkan.
  - 🔴 **titik merah** — halaman terhenti (crash), klik untuk muat ulang.
- **Bawah kiri** — jumlah akun aktif/tidur · **⚙** — buka Pengaturan.

**Bilah atas:**
| Tombol | Fungsi |
| --- | --- |
| `▤` | Lipat/bentangkan sidebar |
| `←` `→` | Kembali / maju dalam riwayat halaman |
| `⟳` | Muat ulang halaman |
| `🏠` | Kembali ke beranda muse.ai |
| `muse.ai 🔒` | URL aktif (kunci = HTTPS aman); ikon salin untuk menyalin URL |
| `− 100% +` | Perkecil / perbesar tampilan halaman |
| `Zz` | Tidurkan semua akun lain sekaligus |
| `🌙 / ☀` | Ganti tema gelap/terang |

### 3. Menu klik kanan pada akun

| Menu | Fungsi |
| --- | --- |
| **Muat Ulang** | Refresh biasa (`Ctrl+R`) |
| **Muat Ulang Keras** | Refresh + bersihkan cache halaman |
| **Tidurkan Akun** | Bebaskan RAM akun ini (login tetap tersimpan) |
| **Bersihkan Cache Saja** | Hapus cache **tanpa logout** — berguna bila halaman terasa lambat/berat |
| **Pin ke Atas** | Sematkan akun di bagian atas sidebar |
| **Edit Profil** | Ganti nama, avatar, warna, atau folder |
| **Pindah Folder** | Pindahkan akun ke folder lain / keluar dari folder |
| **Hapus Profil** | Hapus akun **beserta seluruh sesi & datanya** — harus login ulang jika ditambah lagi |

### 4. Mengelola folder

- **Buat folder**: klik ikon **📁+** di sidebar, beri nama.
- **Pindahkan akun**: klik kanan akun → **Pindah Folder** → pilih folder tujuan.
- **Lipat/bentangkan**: klik nama folder.
- **Menu folder** (tombol **⋯** di samping namanya): tambah akun di folder itu, ganti nama, atau hapus folder.
- Menghapus folder **tidak** menghapus akun di dalamnya — akun otomatis pindah ke daftar utama.

### 5. Pengaturan (⚙)

| Pengaturan | Default | Keterangan |
| --- | --- | --- |
| **Tema** | Sistem | Terang / Gelap / ikuti Windows |
| **Tidurkan otomatis setelah diam** | 30 menit | Akun yang tidak dibuka selama ini ditidurkan otomatis |
| **Maks. akun aktif serentak** | 5 | Jika membuka lebih banyak, akun paling lama tidak dipakai otomatis ditidurkan (LRU) |
| **URL Layanan** | `https://muse.ai` | Hanya-baca |

### 6. Pintasan keyboard

| Pintasan | Fungsi |
| --- | --- |
| `Ctrl + N` | Tambah akun baru |
| `Ctrl + 1` … `Ctrl + 9` | Pindah cepat ke akun urutan ke-1 s.d. ke-9 |
| `Ctrl + B` | Mode sidebar ringkas (hanya ikon) / normal |
| `Ctrl + R` | Muat ulang halaman aktif |
| `Ctrl + Shift + R` | Muat ulang keras |
| `Ctrl + Shift + H` | Tidurkan semua akun lain |

### 7. Jika terjadi masalah

- **Halaman terhenti** → muncul overlay *"Halaman terhenti"* dengan tombol **"Klik untuk muat ulang"**. Akun lain tidak terpengaruh.
- **Halaman lambat/berat** → klik kanan akun → **Bersihkan Cache Saja** (login tetap aman).
- **Login hilang di satu akun** → cek apakah profilnya terhapus; hapus profil memang menghapus sesinya.
- **Data aplikasi** tersimpan di `%APPDATA%\Akun Muse\workspace-data.json` — salin folder ini untuk backup, atau hapus untuk reset penuh.

> ⚠️ **Tips penting:** jangan login akun muse.ai yang *sama* di dua profil berbeda — gunakan satu profil per akun agar sesinya tidak saling menimpa.

---

## ⌨️ Untuk Pengembang

### Struktur proyek

```text
docs/          PRD (dokumen kebutuhan produk)
scripts/       smoke test end-to-end (dijalankan via electron + esbuild)
src/
  shared/      types, skema Zod, konstanta (dipakai main + preload + renderer)
  main/        proses utama Electron: store JSON, sesi partisi, WebContentsView,
               hibernasi/LRU, IPC handler, lifecycle
  preload/     contextBridge API window.akunMuse (contextIsolation + sandbox)
  renderer/    React + Tailwind: Sidebar, TopControlStrip, modals, store Zustand
tests/         unit test: store-manager, session-manager, hibernate-manager
```

### Skrip npm

| Perintah | Keterangan |
| --- | --- |
| `npm run dev` | Mode pengembangan (electron-vite, hot reload) |
| `npm run typecheck` | TypeScript strict check |
| `npm run test` | Unit test (Vitest) |
| `npm run build` | Build produksi main/preload/renderer |
| `npm run build:win` | Typecheck + build + installer NSIS `dist/Akun-Muse-Setup-<versi>.exe` |

### Smoke test manual

```powershell
npx.cmd esbuild scripts/smoke-main.ts --bundle --platform=node --format=cjs `
  --external:electron --outfile=out/smoke/smoke-main.js
node_modules\electron\dist\electron.exe out\smoke\smoke-main.js
```

### Catatan teknis

- **Penyimpanan**: JSON atomic write (tulis ke file sementara → rename) — tanpa SQLite, tanpa dependensi native C++ (zero `node-gyp`). File korup otomatis dipulihkan ke `workspace-data.corrupt.<waktu>.json`.
- **Keamanan renderer**: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, CSP ketat di `index.html`.
- **User-Agent bersih**: token `Electron/x.y.z` dan nama app dihapus sehingga muse.ai melihat UA Chrome desktop biasa.
- **Hapus profil**: view dihancurkan → storage dibersihkan → direktori partisi dihapus (dengan retry di latar belakang untuk file yang masih dipegang Windows; sisa disapu saat aplikasi dibuka berikutnya).
- **Single instance lock**: hanya satu jendela yang boleh berjalan agar file JSON tidak ditulis bersamaan.

## 📄 Lisensi

MIT
