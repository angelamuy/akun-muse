# Laporan Uji Penerimaan `T01–T30` — Akun Muse `2.0.0-preview.1`

Ringkasan hasil verifikasi pada commit kerja di atas `5e142a6` (belum di-commit):
- **Typecheck (`tsc --noEmit`):** Lulus (0 error).
- **Automated Test (`Vitest`):** **6/6 file, 41/41 pengujian lulus**.
- **Build Produksi & Installer (`npm.cmd run build:win`):** Lulus.
  - `dist/Akun-Muse-Setup-2.0.0-preview.1.exe`: **`124,608,139` byte (`118.84 MB`)** *(belum ditandatangani kode / unsigned)*.
  - `dist/win-unpacked`: **`407,564,254` byte (`388.68 MB`)**.
- **Smoke-test Paket (`dist\win-unpacked\Akun Muse.exe`):** Lulus (`ALIVE_AFTER_6S=True`, 4 proses, `296.72 MB`, folder `%LOCALAPPDATA%\Akun Muse\v2\{backups,cache,db,logs,media,runtime}` terbentuk, 1 file log).

---

## Tabel Pemetaan `T01–T30`

| Kode · Prioritas | Kebutuhan PRD | Status | Bukti / Metode Verifikasi |
| --- | --- | --- | --- |
| **T01 · P0** | AK-01, AK-02 | **Lulus (Otomatis)** | `tests/database-profiles-jobs.test.ts` (`T01 — Batas 20 profil, keunikan alias, rename stabil`): transaksi cap 20, `UNIQUE COLLATE NOCASE`, validasi panjang 1–50, rename tidak memutus relasi. |
| **T02 · P0** | AK-03, AK-04, AR-02 | **Lulus Sebagian (Runtime + Manual)** | Isolasi cookie lintas partisi & Reduced Chrome UA diverifikasi di runtime Electron 45 (`bench.cjs`) + `tests/session-manager.test.ts` + `tests/url-policy.test.ts`. Login OAuth Google/Apple nyata ke muse.ai perlu uji manual pengguna. |
| **T03 · P0** | AK-05, DT-02 | **Lulus (Otomatis)** | `tests/database-profiles-jobs.test.ts` (`T03 — Media terlepas saat hapus profil & tidak tertaut ke alias baru`). |
| **T04 · P0** | UX-01, UX-02 | **Lulus (Visual + Kode)** | Tangkapan layar `1366 × 768` (Terang & Gelap, 20 profil, 0 overflow horizontal, truncation alias panjang, filter & 6 penghitung). Pengujian skala DPI 125% dan pengetikan langsung di kolom teks Muse perlu verifikasi manual tambahan. |
| **T05 · P0** | DS-01, DS-02, DS-03 | **Lulus (Otomatis + Visual)** | `tests/quota-engine.test.ts` (`T05 — Contoh 5 profil PRD Bagian 6`) + inspeksi visual Dashboard & Detail Profil (kuota umum & video terpisah, badge `WORKING` + ikon tidur). |
| **T06 · P0** | DS-04, DS-05 | **Lulus (Otomatis)** | `tests/quota-engine.test.ts` (`T06 — DS-04 & DS-05 masa berlaku, offline, konflik, ganti sesi`). |
| **T07 · P0** | KU-01, KU-02 | **Lulus (Otomatis)** | `tests/quota-engine.test.ts` (`T07 — KU-01 & KU-02 validasi nilai dan countdown`). |
| **T08 · P0** | KU-03, KU-05 | **Lulus (Otomatis)** | `tests/quota-engine.test.ts` (`T08 — KU-05 estimasi waktu reset & perlintasan tengah malam`). |
| **T09 · P0** | KU-04, PF-02 | **Lulus (Otomatis)** | `tests/hibernation-resources.test.ts` (`T09 — PF-02 CheckScheduler deduplikasi & backoff`). Polling latar tanpa K3 dinonaktifkan. |
| **T10 · P0** | VD-01, VD-02, VD-03, AR-03 | **Lulus (Otomatis)** | `tests/database-profiles-jobs.test.ts` (`T10, T11, T18 — Satu giliran video, VD-04 ambigu, dan pemulihan crash`) + `requestSingleInstanceLock()` di `src/main/index.ts`. |
| **T11 · P0** | VD-03, VD-04 | **Lulus (Otomatis)** | `tests/database-profiles-jobs.test.ts` (`T10, T11, T18`): status ambigu tidak mengirim ulang otomatis dan memerlukan keputusan sadar (`AmbiguousJobModal`). |
| **T12 · P0** | VD-05, KU-01 | **Lulus (K6 Dinonaktifkan Jujur)** | Karena **K6** tidak tersedia, pengalihan lintas akun otomatis dinonaktifkan secara desain (`capabilities.ts`, `settings.allowOfficialAutoSwitch` tidak menjalankan auto-switch). |
| **T13 · P0** | VD-06, MD-01, MD-02 | **Lulus (Otomatis)** | `tests/backup-migration-media-privacy.test.ts` (`T13 — Media atomic import, collision-free rename & SHA-256 dedup`). Pengujian putus unduhan jaringan nyata di Muse memerlukan uji manual. |
| **T14 · P0** | HB-01, HB-02 | **Lulus (Otomatis + Runtime)** | `tests/hibernation-resources.test.ts` (`T14 & T15`) + bukti pelepasan halaman `afterRelease` di `bench.cjs` (turun 41 MB, proses 5 → 4). |
| **T15 · P0** | HB-01, HB-02, RC-01 | **Lulus (Otomatis)** | `tests/hibernation-resources.test.ts` (`T14 & T15 — HB-01 4-tier hibernation & RC-01 exit risks`): Keep Awake saja tidak memunculkan dialog keluar. |
| **T16 · P0** | HB-03, PF-01 | **Lulus (Otomatis)** | `tests/hibernation-resources.test.ts` (`T16 — PF-01 pengendalian beban & hysteresis 30 detik`). |
| **T17 · P0** | NT-01, NT-02 | **Lulus (Otomatis)** | `tests/backup-migration-media-privacy.test.ts` (`T17 — NT-01 & NT-02 deduplikasi notifikasi lintas restart`). Tampilan toast native Windows saat notifikasi sistem aktif/nonaktif disarankan diuji manual. |
| **T18 · P0** | RC-01, RC-02 | **Lulus (Otomatis + Smoke)** | `tests/database-profiles-jobs.test.ts` (`T10, T11, T18 — pemulihan crash`) + smoke-test `Akun Muse.exe` dengan `LOCALAPPDATA` terisolasi. |
| **T19 · P0** | DT-01, DT-02, MD-01 | **Lulus (Otomatis)** | `tests/database-profiles-jobs.test.ts` (`T19 — Retensi 90 hari & rollup bulanan idempoten`) + `T13` dedup SHA-256 + pemangkasan log 14 hari (`logger.ts`). |
| **T20 · P0** | MD-02, NF-05 | **Lulus (Otomatis + Runtime)** | `tests/hibernation-resources.test.ts` (`T20 — MD-02 & NF-05 hysteresis ruang disk 15 GB / 17 GB`) + banner merah aktual terverifikasi saat `C:` ≈ 7.04 GB. |
| **T21 · P0** | PV-01, PV-02, PV-03, AR-02 | **Lulus (Otomatis)** | `tests/backup-migration-media-privacy.test.ts` (`T21 — PV-01..03 log tersaring & enkripsi AES-256-GCM`), izin default-deny (`session-manager.ts`), `contextIsolation: true`, `sandbox: true`. |
| **T22 · P0** | MG-01, BK-01 | **Lulus (Otomatis)** | `tests/backup-migration-media-privacy.test.ts` (`T22 — MG-01 migrasi idempoten 8 profil tanpa mengubah sumber` + `autoImportLegacyOnFirstLaunch` sekali jalan). UI tombol impor manual dihapus; profil v1 terbawa otomatis saat start perdana tanpa menyentuh sumber (login ulang manual sekali), dan seluruh pembaruan v2.x mempertahankan data & sesi di `%LOCALAPPDATA%\Akun Muse\v2` (`deleteAppDataOnUninstall: false`). |
| **T23 · P0** | IN-01, AR-01 | **Lulus Sebagian (Build + Smoke)** | Build NSIS per-user pada Windows 10 LTSC 2019 build 17763 lulus; `dist\win-unpacked\Akun Muse.exe` berjalan bersih tanpa WebView2 Runtime eksternal. Uji instalasi di akun Windows standar belum dijalankan. |
| **T24 · P0** | BK-01, IN-02, IN-03, RC-02 | **Sebagian (BK-01 Lulus; Code Signing Ditunda)** | Cadangan `pre_change` & pemulihan database rusak (`DbRecoveryScreen`) diimplementasikan; `deleteAppDataOnUninstall: false` di `electron-builder.yml`. Penandatanganan kode & auto-updater bertanda tangan belum dikonfigurasi pada build pratinjau ini. |
| **T25 · P0** | AR-01, NF-01..04, NF-06 | **Lulus dengan Kesenjangan `NF-01`** | Lihat [docs/r0-evaluation.md](r0-evaluation.md). Electron 45 dipilih berbasis fakta host; `NF-01` (≤ 20 MB) **tidak tercapai** (installer `118.84 MB` karena Chromium dibundel). |
| **T26 · P1** | AK-06, UX-01, PF-03 | **Lulus (Implementasi + Visual)** | Tema Terang/Gelap/Sistem, Bahasa `id`/`en`, ikon/warna profil, dan Mode Hemat (`.eco-mode` mematikan animasi nonesensial) tersedia dan teruji secara visual. |
| **T27 · P1** | ST-01, ST-02, ST-03 | **Lulus (Otomatis + Visual)** | `tests/quota-engine.test.ts` (`T27 — ST-01..03 statistik gabungan & poin persentase`) + inspeksi visual `StatisticsView`. |
| **T28 · P1** | CT-01, CT-02, RC-03 | **Lulus (Otomatis)** | `tests/backup-migration-media-privacy.test.ts` (`T28 — CT-01 prioritas kelanjutan percakapan & materi hilang`) + draf terlindungi DPAPI dengan auto-save 1 detik. |
| **T29 · P1** | MD-03, BK-02, BK-03 | **Lulus (Otomatis)** | `tests/backup-migration-media-privacy.test.ts` (`T29 — BK-02 rotasi 7 cadangan valid & BK-03 restorasi selektif`). |
| **T30 · P2** | CT-03, VD-02, PV-02 | **Ditunda (P2)** | Integrasi opsional / eksperimen fase P2 berada di luar cakupan R1–R2. |

---

## Catatan Keterbatasan & Tindak Lanjut Rilis

1. **Pratinjau Terbatas (`2.0.0-preview.1`):** Kemampuan **K2–K5** masih *belum terbukti* dan **K6** *tidak tersedia* — tidak ada simulasi API resmi Muse.
2. **Ukuran Installer (`NF-01`):** `118.84 MB` (di atas target ideal ≤ 20 MB) akibat Chromium dibundel oleh Electron 45.
3. **Code Signing:** Build installer saat ini **unsigned** (`no code signing certificate configured, signing is skipped`).
4. **Ruang Kosong Drive `C:` Host:** Terukur `7.04 GB` (< `15 GB`), sehingga aplikasi pada mesin ini secara benar akan menampilkan peringatan penyimpanan dan menunda penyalinan otomatis.
5. **Pengujian Manual yang Disarankan Sebelum Pemakaian Harian:** Login OAuth nyata ke muse.ai pada beberapa profil, pengetikan langsung pada kolom prompt Muse dengan pintasan keyboard aktif, DPI 125%, putus unduhan jaringan nyata, dan pemasangan installer dari akun Windows standar.
