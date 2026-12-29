# DESIGN.md — Akun Muse (Warm Graphite & Studio Ivory)

Sistem desain operasional **Akun Muse v3.3.0**, dirancang berdasarkan prinsip [`no-slop-ui`](.agents/skills/no-slop-ui/SKILL.md) dan *Operate mode* (`pbakaus/impeccable`).

## 1. Arah Visual
- **Mode:** *Operate* — aplikasi desktop kerja untuk menyusun prompt & referensi video, merakit `.ZIP`, dan mengelola akun `muse.ai`. Alat harus menghilang ke dalam pekerjaan.
- **Harmoni Brand:** Netral hangat (*Warm Graphite* di tema gelap, *Warm Alabaster* di tema terang) yang selaras dengan ikon aplikasi (boneka krem di dalam kapsul hitam mengilap).
- **Tanpa AI Slop:**
  - Tidak ada gradasi biru-ungu pada tombol atau latar (`--brand-gradient` dihapus).
  - Tidak ada glow berwarna, glassmorphism, atau eyebrow/kicker di atas judul.
  - Tidak ada nomor langkah artifisial (`1. / 2. / 3.`) atau kartu bertumpuk untuk memisahkan field satu form.
  - Tidak ada pill raksasa (`rounded-full`) untuk tombol aksi utama atau tab.

## 2. Palet Warna (CSS Variables)

### Tema Gelap — Warm Graphite
| Token | Nilai | Penggunaan |
|---|---|---|
| `--bg` | `#0c0d10` | Kanvas utama |
| `--sidebar` | `#111216` | Sidebar navigasi (layer netral kedua) |
| `--surface` | `#16171c` | Surface bar atas/bawah, panel daftar, modal |
| `--surface-subtle` | `#1d1f26` | Kontrol sekunder & badge netral |
| `--card-hover` | `#22252e` | Hover baris & tombol ghost |
| `--card-active` | `#23262f` | Item navigasi/akun aktif |
| `--border` | `#24262f` | Garis pemisah 1px |
| `--border-strong` | `#343845` | Border input & dropzone |
| `--text` | `#f2f2f0` | Teks utama (kontras > 15:1) |
| `--text-muted` | `#9396a3` | Teks sekunder (kontras > 5.8:1) |
| `--primary-bg` / `--primary-fg` | `#f3f1ec` / `#111216` | Tombol utama solid kontras tinggi |
| `--accent` | `#5b8def` | Fokus ring & seleksi terkendali |
| `--online` / `--warn` / `--danger` | `#34d399` / `#f59e0b` / `#f87171` | Indikator status semantik saja |

### Tema Terang — Warm Alabaster
| Token | Nilai | Penggunaan |
|---|---|---|
| `--bg` | `#f7f6f3` | Kanvas utama |
| `--sidebar` | `#efeee9` | Sidebar navigasi |
| `--surface` | `#ffffff` | Surface bar, panel daftar, modal |
| `--surface-subtle` | `#f1f0eb` | Kontrol sekunder |
| `--card-hover` | `#e7e5de` | Hover baris |
| `--card-active` | `#e6e4dc` | Item aktif |
| `--border` | `#e2e0d8` | Garis pemisah 1px |
| `--border-strong` | `#cbc8bc` | Border input & dropzone |
| `--text` | `#151619` | Teks utama |
| `--text-muted` | `#5d606b` | Teks sekunder |
| `--primary-bg` / `--primary-fg` | `#16171a` / `#ffffff` | Tombol utama solid ink |
| `--accent` | `#2563eb` | Fokus ring & seleksi |

## 3. Tipografi & Geometri
- **Satu keluarga font:** `'Segoe UI Variable', 'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif`.
- **Skala tetap:** `13px` body, `12px` label/meta, `18px` judul paket di composer, `tabular-nums` untuk RAM, CPU, ukuran file, dan zoom.
- **Radius seragam:** `8px` (`rounded-lg`) untuk tombol, input, tab, dan baris; `12px` (`rounded-xl`) untuk grup daftar, kontainer media, dan modal.
- **Elevasi satu kali:** Gunakan `1px solid var(--border)` untuk pemisahan panel; hanya modal/dropdown melayang yang memakai `var(--shadow)`.

## 4. Pola Tata Letak
- **Buat Paket:** Studio Composer terpadu (`toolbar atas` → `area scroll bersih tanpa kotak bertumpuk` → `action bar bawah sticky`). Tombol utama **`Buat ZIP & Buka di Muse`** selalu terlihat tanpa harus scroll pada `1366 × 768`.
- **Layar Muse:** Bar kontrol kompak seragam (`rounded-lg`) + viewport `muse.ai` penuh 100%.
- **Akun & Paket:** Underline tabs (`border-b` + garis bawah aktif `2px solid var(--text)`), daftar baris `divide-y` dalam satu kontainer `rounded-xl border` (bukan grid KPI atau kartu terpisah).
- **Empty & Error States:** Ringkas, instruktif, tanpa jargon teknis atau label internal (seperti `(P1)`).

## 5. Interaksi & Gerak
- Pergantian tema dan tab aktif bersifat instan tanpa animasi tunda atau fade abu-abu di tengah transisi.
- Dinonaktifkan penuh saat `Mode Hemat` (`.eco-mode`) aktif.
- `::selection`, `caret-color`, scrollbar, `text-underline-offset`, dan `focus-visible` mengikuti palet tema.
