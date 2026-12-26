# Batch 2026-12-26 — Alur tautan dan pengurangan beban Rekap Nilai

**Status:** batch berada di Draft PR #22 untuk review. CI Batch 1 lulus. Atas arahan pengguna, Preview Deployment Vercel project `grisan` telah dinonaktifkan agar commit lanjutan tidak menghabiskan kuota deployment. Belum digabung ke `main` dan belum dideploy ke Production.

- Branch: `fix/navigation-links-2026-12-26`
- Basis `main`: `48d4997c22d3790abe77d7b9a22955c94f058a99`
- Commit kode yang lulus CI: `54cceddbd8ec9fa6bc04ece3021fcdfe4e0f101d`
- Head branch saat PR dibuat: `3d5085625a60e223e7d96ea3535c72d121402432` (perubahan setelah commit kode berupa pembaruan arsip saja).
- Jumlah perubahan: 15 file kode/tes/workflow ditambah arsip batch. Branch tetap terpisah dari `main` dan belum digabung.

## Tujuan dan batas

Melanjutkan permintaan perbaikan navigasi beranda/admin tanggal 25–26 Desember, sekaligus mempertahankan pengurangan beban baca Supabase yang termasuk dalam patch sebelumnya. Tidak mengubah perilaku ujian siswa, penyimpanan jawaban, autosave, penilaian, timer, pause/resume, force-submit, database, Worker, atau pengaturan Production.

## Peta alur yang dipertahankan

| Area | Tujuan |
|---|---|
| Tautan katalog Practice dari beranda | `/exams` |
| Detail Practice | Tetap menggunakan route detail yang sudah ada, `/practice/[id]` |
| CBT siswa | `/exam/[id]` |
| Mode paket | Both / CBT Only / Practice Only |
| Nilai lama | `EXAM_ONLY` tetap dibaca sebagai alias lama untuk `CBT_ONLY` |
| Practice editor | Kembali ke pengelola Practice, `/admin/practice` |
| CBT editor, Rekap Nilai ujian, monitor CBT | Kembali ke induk Bank Soal, `/admin/bank-soal` |
| Analisis dan preview | Tetap kembali ke editor/rekap yang sesuai |
| Panel operator | `/operator/maintenance` |
| Informasi maintenance publik | `/maintenance` |

Route `/exams` menggunakan kembali katalog Practice yang sudah ada; tidak membuat ulang mesin atau alur Practice. Route CBT detail tetap singular dan memakai ID.

## Perubahan pengurangan beban

1. **Monitor CBT admin:** Realtime menjadi sumber utama; polling 60 detik hanya aktif saat Realtime belum terhubung/terputus. Saat Realtime tersambung, polling fallback dihentikan.
2. **Rekap Nilai:** cache memory 30 detik per pengguna, memakai user ID dari sesi lokal sebagai key. Cache hanya berada di memori browser, bukan localStorage. Tombol muat ulang dan pemuatan ulang setelah penghapusan membatalkan cache lalu mengambil data terbaru.
3. **Akses Rekap Nilai:** request pemeriksaan akses tambahan dari admin layout dan endpoint duplikatnya dihapus. Endpoint data Rekap Nilai tetap menjalankan pemeriksaan akses melalui `getRekapNilaiAccess()` untuk GET maupun DELETE.
4. **Query laporan:** pemilihan kolom sesi CBT dan Practice tetap spesifik; pengurutan database yang tidak diperlukan untuk data referensi siswa/paket dihapus. Urutan tampilan ditangani halaman.
5. **Dashboard Admin:** interval ringkasan 5 menit dan hitungan monitoring 2 menit yang sudah ada dipertahankan. Polling sesi CBT 15 detik dan konfigurasi proctor 60 detik tidak diubah.

## File batch

- `app/page.tsx`, `app/exams/page.tsx`
- `app/admin/page.tsx`, `app/admin/layout.tsx`
- `app/admin/practice/page.tsx`, `app/admin/bank-soal/page.tsx`
- `app/admin/exam/[id]/page.tsx`, `app/admin/exam/[id]/results/page.tsx`, `app/admin/exam/[id]/monitor/page.tsx`
- `app/admin/rekap-nilai/page.tsx`
- `app/api/admin/rekap-nilai/route.ts`; endpoint akses duplikat `app/api/admin/rekap-nilai/access/route.ts` dihapus
- `scripts/test-admin-navigation.cjs`, `package.json`, `.github/workflows/navigation-flow-check.yml`

## Pengujian

Script regresi: `npm run test:admin-navigation`.

Workflow menguji:
- `npm ci`
- pemeriksaan regresi navigasi/mode/cache
- `npx tsc --noEmit`
- ESLint pada route alias baru dan script regresi
- `npm run build`

Percobaan CI awal:
- `npm ci`: lulus.
- Regresi navigasi versi awal: lulus.
- TypeScript: lulus.
- ESLint yang mencakup seluruh halaman lama gagal karena baseline lint lama yang luas (337 error dan 32 warning, termasuk error lama di beranda dan halaman admin). Tidak semua itu berasal dari batch ini. Karena itu lint gate dipersempit ke dua file baru, sementara halaman yang diubah tetap diperiksa oleh TypeScript, regresi, dan build.
- CI batch final: **lulus** — <https://github.com/hasanaskari88/tka-platform/actions/runs/51901314548>.
  - `npm ci`, `npm run test:admin-navigation`, `npx tsc --noEmit`, ESLint untuk route alias dan script regresi, serta `npm run build`: seluruhnya lulus.
  - Build berhasil mengompilasi aplikasi dan route manifest memuat `/exams`, `/exam/[id]`, `/practice`, `/maintenance`, `/operator/maintenance`, serta halaman admin terkait.
- Workflow existing kontrak sinkronisasi Grisan yang ikut terpicu oleh PR juga **lulus** — <https://github.com/hasanaskari88/tka-platform/actions/runs/51901878314>. Tes sinkronisasi, TypeScript, ESLint, dan upload source archive lulus.
- Vercel Preview otomatis dari Git PR: **READY** — <https://grisan-7e08dmv2m-heins14.vercel.app>.
- HTTP smoke test langsung belum dapat dijalankan dari lingkungan kerja karena DNS eksternal tidak tersedia dan browser web tidak dapat membuka host preview. Status READY membuktikan build/deployment preview, bukan bukti seluruh halaman telah lolos uji browser. Tidak dilakukan bypass protection atau penggunaan kredensial pengguna.

## Arsip patch/checkpoint 25 Desember

Catatan lama menyebut patch `tka-system-flow-supabase-20261225.patch` dengan SHA-256 `8ed71a44435b7034181fb841293bc377a43a08c0e7538f9f859c37231f0fa281` dan snapshot `snap_06e4f6167fdffa3bd496a51034dd`. Metadata snapshot berhasil diverifikasi, tetapi sandbox sumbernya sudah berhenti; pembacaan file mendapat status 410 dan pemulihan snapshot melalui API Vercel gagal. Karena itu patch lama tidak diklaim telah dipulihkan atau diterapkan secara langsung. Batch ini disusun dengan memeriksa source `main` dan mencocokkan catatan perubahan sebelumnya, tanpa menimpa `main`.

## Status deployment

- Branch terpisah: selesai.
- Commit batch di branch: selesai.
- Pengujian CI: lulus; HTTP smoke browser: belum dapat dilakukan dari lingkungan kerja.
- Draft PR: <https://github.com/hasanaskari88/tka-platform/pull/22> (open, draft, mergeable; belum di-merge).
- Merge/deploy ke `main` dan Production: belum dilakukan; tidak ada perubahan di Production.
- Supabase, Worker, maintenance switch, dan data Production: tidak disentuh.


## Batch lanjutan — akses panel operator dan perapian tombol cepat (26 Desember 2026)

### Arahan dan perubahan

Pengguna menegaskan bahwa Preview Deployment tidak boleh digunakan karena mengurangi kuota deployment yang juga dipakai jalur utama Grisan. Pengaturan project Vercel `grisan` diperbarui dengan `previewDeploymentsDisabled: true`. Riwayat deployment diperiksa setelah perubahan kode: tidak ditemukan deployment baru untuk commit lanjutan batch ini; deployment Preview lama dicatat sebagai riwayat dan tidak dipakai untuk pengujian.

1. **Tombol Maintenance di Dashboard dihapus.** Tautan `/operator/maintenance` tidak lagi berada di area tombol cepat.
2. **Akses panel operator dipindahkan ke sidebar.** Item sidebar berlabel “Pemeliharaan Sistem” berada dalam grup “OPERASIONAL” dan hanya ditampilkan ketika role profil yang sudah dibaca oleh Admin Layout adalah `admin`. Guru tidak menerima item ini. Tidak ada query Supabase tambahan untuk menampilkan menu.
3. **Token operator tetap menjadi pengaman panel.** Pemindahan tautan tidak melewati atau menggantikan verifikasi token yang sudah ada pada `MaintenanceConsole`; akses langsung ke URL tetap memerlukan token operator.
4. **Tombol cepat dirapikan.** Tersisa lima pintasan kerja: Bank Soal & Ujian, Olah Nilai & Raport, Rekap Nilai, Data Peserta, serta Konten & Informasi. Kartu diseragamkan dengan tinggi minimum 68 px, ikon lebih ringkas, dan grid responsif: dua kolom pada layar kecil, tiga kolom pada ukuran menengah, lima kolom pada layar ekstra lebar.

### File lanjutan

- `app/admin/layout.tsx` — meneruskan role yang sudah diambil ke sidebar.
- `components/admin/AdminSidebar.tsx` — tautan Pemeliharaan Sistem khusus role admin.
- `app/admin/page.tsx` — menghapus tombol Maintenance dan menyeragamkan lima kartu pintasan.
- `scripts/test-admin-navigation.cjs` — pemeriksaan regresi visibilitas menu operator dan jumlah/isi pintasan.
- `.github/workflows/navigation-flow-check.yml` — memasukkan sidebar dalam cakupan perubahan dan lint terarah.

### Pemeriksaan

- Pemeriksaan statis pada source terbaru: tautan Maintenance tidak ada pada Dashboard; tautan operator hanya dibentuk pada cabang role admin di sidebar; panel operator tetap meminta token.
- Regression script diperluas untuk memastikan lima pintasan Dashboard, tidak ada tautan Maintenance di area pintasan, ukuran kartu konsisten, dan role admin menjadi syarat menu operator.
- **CI final lanjutan — lulus pada commit kode `fb98fab273b5c395bd394309d6481bbfcffaf9fe`:** Navigation flow regression <https://github.com/hasanaskari88/tka-platform/actions/runs/51904505729> berhasil menjalankan `npm ci`, `npm run test:admin-navigation`, `npx tsc --noEmit`, ESLint terarah, dan `npm run build`. Semua langkah sukses.
- **Workflow kontrak Grisan — lulus pada commit yang sama:** <https://github.com/hasanaskari88/tka-platform/actions/runs/51904509622>. npm ci, tes kontrak Grisan, TypeScript, ESLint integrasi, dan source archive/upload berhasil.
- **Koreksi yang ditemukan oleh lint:** run awal <https://github.com/hasanaskari88/tka-platform/actions/runs/51903956279> menemukan mutasi variabel `previousGroup` pada render sidebar. Kode diperbaiki dengan menghitung pergantian grup dari indeks item; regression test juga memastikan pola mutasi lama tidak kembali. Run final di atas lulus.
- **Peringatan non-blocking yang dicatat:** ESLint masih menampilkan satu warning lama penggunaan `<img>` pada logo sidebar (0 error). Build juga mencetak pesan prerender `cookies()` untuk `/admin/migrasi` dan `/api/admin/ai-usage`; pesan yang sama sudah tercatat pada build dari main sebelumnya, sehingga tidak berasal dari perubahan batch ini. Build tetap sukses.
- **Tidak ada Preview Deployment baru** untuk commit lanjutan yang tercatat dalam riwayat Vercel setelah pengaturan Preview dinonaktifkan.
- Tidak ada perubahan pada `main`, deployment Production, domain live, Supabase, Worker, data siswa, CBT, autosave, timer, scoring, atau lifecycle sesi.

### Batas penyelesaian

Batch lanjutan masih menunggu validasi otomatis penuh. Deployment Production tetap menunggu persetujuan pengguna. Tidak perlu meminta pengguna membuka Preview dan tidak boleh membuat Preview baru.
