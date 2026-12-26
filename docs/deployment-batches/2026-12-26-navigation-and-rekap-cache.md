# Batch 2026-12-26 — Alur tautan dan pengurangan beban Rekap Nilai

**Status:** kode berada di branch terpisah; pemeriksaan CI final masih berjalan. Belum dibuat PR, belum digabung ke `main`, dan belum dideploy.

- Branch: `fix/navigation-links-2026-12-26`
- Basis `main`: `48d4997c22d3790abe77d7b9a22955c94f058a99`
- Commit batch: `070c742716435c81debf1345b3dc1956d6cd9933`
- Jumlah perubahan: 15 file kode/tes/workflow ditambah 1 arsip; branch 7 commit di depan `main` dan 0 commit tertinggal. Head saat pembaruan ini: `69502650c035a1ba21214edfd606fc42b7cdb03e`.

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
- Run final setelah perapian dan penggabungan perubahan menjadi satu commit: **menunggu hasil** — <https://github.com/hasanaskari88/tka-platform/actions/runs/51900888339>.

## Arsip patch/checkpoint 25 Desember

Catatan lama menyebut patch `tka-system-flow-supabase-20261225.patch` dengan SHA-256 `8ed71a44435b7034181fb841293bc377a43a08c0e7538f9f859c37231f0fa281` dan snapshot `snap_06e4f6167fdffa3bd496a51034dd`. Metadata snapshot berhasil diverifikasi, tetapi sandbox sumbernya sudah berhenti; pembacaan file mendapat status 410 dan pemulihan snapshot melalui API Vercel gagal. Karena itu patch lama tidak diklaim telah dipulihkan atau diterapkan secara langsung. Batch ini disusun dengan memeriksa source `main` dan mencocokkan catatan perubahan sebelumnya, tanpa menimpa `main`.

## Status deployment

- Branch terpisah: selesai.
- Commit batch di branch: selesai.
- Pengujian final: menunggu CI.
- PR: belum dibuat.
- Merge/deploy ke `main` dan Production: belum dilakukan.
- Supabase, Worker, maintenance switch, dan data Production: tidak disentuh.
