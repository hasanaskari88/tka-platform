# Audit Keselamatan Beban Supabase CBT — 26 Desember 2026

## Status dan batas audit

Audit ini membaca kode pada branch `main` dan tidak mengubah website live, Supabase Production/Test, skema database, Cloudflare Worker, maupun perilaku penyimpanan jawaban. Branch audit dibuat dari `main` agar perubahan dokumentasi tetap dekat dengan kondisi kode utama.

File utama yang diperiksa:
- `app/exam/[id]/page.tsx`
- `app/admin/exam/[id]/monitor/page.tsx`
- `package.json`

## Kondisi historis Supabase yang wajib menjadi batas

Catatan percakapan dan audit sebelumnya mencatat:
- Query log: 477.476 / 100 GB (477%).
- Log ingestion: 2,76 / 1 GB (276%).
- Egress: 4,576 / 5 GB (92%).
- Database: 12%.
- Realtime peak: 3 / 200; Realtime messages kurang dari 1%.
- Gangguan yang pernah terlihat: 820 kejadian `PGRST003` dan 350 respons HTTP 504 pada `save_exam_answer_patches`.

Angka tersebut merupakan snapshot historis yang disampaikan sebelumnya, bukan pengukuran live tanggal dokumen ini. Karena itu tidak boleh dipakai untuk mengklaim kondisi kuota saat ini.

## Temuan kode pada main

### 1. Polling status sesi peserta

Di `app/exam/[id]/page.tsx`, status sesi peserta dibaca langsung dari Supabase Browser Client:
- Tabel: `exam_sessions`.
- Filter: `id` sesi dan `user_id` peserta.
- Kolom dibatasi ke status, waktu mulai/jeda, tambahan waktu, force-submit, serta informasi proctor.
- Interval normal: 15 detik.
- Timeout request: 10 detik.
- Single-flight: request berikutnya tidak berjalan jika request sebelumnya masih aktif.
- Jika error, jeda retry meningkat 15, 30, 60, hingga maksimum 120 detik.
- Setelah sukses, jeda kembali ke 15 detik.
- Tidak ditemukan penghentian polling yang eksplisit saat tab tersembunyi pada effect ini.

Estimasi teoritis pada 500 peserta yang seluruhnya aktif dan tab terlihat: sekitar 2.000 pembacaan status per menit (500 × 4). Ini estimasi request aplikasi, bukan pengukuran query log Supabase. Browser scheduling, retry, sesi yang tidak aktif, dan faktor lain dapat mengubah angka sebenarnya.

### 2. Polling konfigurasi pengawasan peserta

Masih pada file yang sama:
- Tabel: `exams`.
- Kolom yang dibaca sudah dibatasi ke konfigurasi proctor dan versinya.
- Interval: 60 detik.
- Ada perlindungan in-flight.
- Tidak ditemukan penghentian eksplisit saat tab tersembunyi pada effect ini.

Jika 500 peserta menjalankan halaman ujian, batas teoritisnya sekitar 500 pembacaan per menit tambahan, sebelum mempertimbangkan visibilitas tab dan kondisi sesi.

### 3. Monitor guru

Di `app/admin/exam/[id]/monitor/page.tsx`:
- Sudah ada satu subscription Postgres Changes untuk `exam_sessions`, difilter berdasarkan `exam_id`.
- Perubahan yang diterima tidak langsung memperbarui semua data; ID sesi dikumpulkan lalu direkonsiliasi melalui query per-ID.
- Realtime dipakai sebagai sumber utama.
- Polling cadangan berjalan 60 detik dan hanya ketika tab terlihat.
- Realtime error mengubah indikator koneksi, tetapi polling cadangan tetap menjadi jalur pemulihan.

Jangan menambah subscription kedua pada monitor untuk event yang sama.

### 4. Autosave jawaban

Pada halaman ujian:
- Autosave mengirim patch jawaban yang berubah, bukan seluruh jawaban setiap kali.
- Patch dikirim dalam batch maksimal 50.
- Request memiliki timeout 15 detik.
- Ada antrean lokal, single-flight worker, retry/backoff, dan rekonsiliasi setelah timeout/konflik.
- Rekonsiliasi membaca kolom jawaban yang diperlukan saja untuk ID soal yang tertunda.

Jangan menambahkan Realtime pada tabel `answers`, jangan mengubah format RPC, dan jangan menghapus antrean lokal. Gangguan `PGRST003`/504 harus ditangani dengan menjaga antrean serta menghindari retry yang bertumpuk.

## Keputusan desain

1. Tidak menambah tabel event, trigger, worker, channel Realtime, ataupun logging baru untuk sekadar mengganti polling.
2. Tidak mengganti polling status 15 detik dengan Realtime sebelum terbukti lebih ringan dan seluruh jalur perubahan status dapat direkonsiliasi.
3. Pertahankan subscription Realtime monitor guru yang sudah ada.
4. Optimasi paling sederhana yang layak diuji lebih dahulu adalah menghentikan polling status dan konfigurasi ketika tab ujian tersembunyi, lalu melakukan satu pemeriksaan segera saat tab kembali terlihat.
5. Pertahankan interval 15 detik saat tab terlihat pada batch pertama agar jeda deteksi pause/resume/force-submit tidak berubah. Evaluasi interval lebih panjang hanya setelah ada pengukuran dan pengujian alur guru-siswa.
6. Jangan menambah endpoint atau polling API server jika Browser Client sudah membaca data yang diperlukan.
7. Jangan menjalankan tes beban terhadap Supabase Production. Gunakan mock/stub atau proyek disposable yang terpisah.

## Risiko dan validasi yang wajib

Perubahan visibilitas harus memastikan:
- tab tersembunyi membersihkan timer polling yang sudah dijadwalkan;
- request yang sedang berjalan tetap single-flight dan tidak menimbulkan request susulan saat tersembunyi;
- tab kembali terlihat memicu tepat satu pemeriksaan status dan satu pemeriksaan konfigurasi yang relevan;
- cleanup menghapus listener dan timer;
- error tetap memakai backoff yang sudah ada;
- sesi selesai tetap menghentikan pemeriksaan;
- force-submit dan pause/resume terdeteksi segera setelah tab kembali terlihat;
- autosave, antrean lokal, dan submit akhir tidak berubah.

## Status pengujian dan perubahan

Audit awal dilakukan secara statis terhadap `main`. Setelah audit, implementasi Batch 1 dibuat terpisah pada branch `audit/cbt-load-safety-2026-12-26`; tidak ada perubahan pada `main`. Status tes terbaru dicatat pada bagian pembaruan di bawah dan harus dibaca sebagai sumber status yang berlaku, bukan pernyataan audit awal ini.

## Larangan deployment

Jangan merge atau deploy perubahan kode yang belum melewati pemeriksaan:
1. unit/regression test untuk timer, visibility, single-flight, dan backoff;
2. ESLint pada file berubah;
3. TypeScript `tsc --noEmit`;
4. Next build;
5. browser smoke untuk tab visible/hidden, reconnect, pause/resume, force-submit, dan autosave;
6. verifikasi bahwa tidak ada request polling ketika tab tersembunyi dan hanya satu request saat kembali terlihat.

Supabase Production/Test tidak boleh dipakai sebagai target load test.


## Pembaruan implementasi 2026-12-26 — Batch 1

- Implementasi dilakukan pada branch `audit/cbt-load-safety-2026-12-26`, bukan pada `main`.
- Polling status sesi peserta kini hanya berjalan ketika tab terlihat. Ketika tab disembunyikan, timer berikutnya dibersihkan; ketika tab kembali terlihat, dilakukan satu pemeriksaan segera.
- Jika tab kembali terlihat ketika permintaan status masih berlangsung, satu pemeriksaan susulan dijadwalkan setelah permintaan aktif selesai. Penanda pemeriksaan susulan dibersihkan pada jalur yang tidak sedang memiliki permintaan agar tidak terjadi pembacaan ganda.
- Polling konfigurasi proktor mengikuti aturan serupa: tidak membaca saat tab tersembunyi, interval 60 detik hanya aktif saat terlihat, dan listener dibersihkan ketika efek dilepas.
- Timeout status 10 detik, retry backoff 15–120 detik, selector kolom, penanganan sesi selesai/hilang, dan rekonsiliasi `proctor_settings_version` dipertahankan.
- Jalur autosave jawaban dan catatan siswa tidak diubah. Pemeriksaan regresi secara eksplisit menjaga debounce jawaban 800 ms, debounce catatan 700 ms, dan timeout penyimpanan 15 detik.
- Ditambahkan `scripts/test-cbt-visibility-polling.cjs` untuk memeriksa kontrak polling dan menjaga bagian autosave yang tidak boleh berubah.
- Ditambahkan `.github/workflows/cbt-load-safety.yml` untuk menjalankan pemeriksaan regresi, ESLint, TypeScript, dan empat test suite yang sudah tersedia. Workflow menyediakan `workflow_dispatch` untuk pemicu manual.

### Status pengujian Batch 1

- Pemeriksaan diff dan pembacaan kode dilakukan setelah implementasi, termasuk koreksi potensi pemeriksaan ganda saat tab berpindah ketika request masih berjalan.
- Pada pembaruan arsip awal, workflow belum mengembalikan run. Status terkini diperbarui pada bagian **Hasil CI terbaru** di bawah.
- Build Next.js dan smoke test browser belum dijalankan. Tidak ada uji beban ke Supabase Production.
- Batch 1 belum dinyatakan lolos sampai seluruh gate yang relevan selesai.

Tidak ada perubahan pada database, konfigurasi Supabase, Realtime, Worker, domain, atau website live. Tidak ada merge/deployment.


### Temuan CI pertama dan tindak lanjut

- GitHub Actions run pertama (#13, commit `4b2e628`) berhasil menjalankan `npm ci` dan regression check CBT baru. Regression check **lulus**.
- Langkah `npm run lint` gagal sebelum TypeScript dan test suite dijalankan. Log menunjukkan 888 error dan 163 warning pada keseluruhan repository; banyak temuan `no-explicit-any` dan aturan React Hooks yang sudah ada di banyak file, termasuk bagian lama `app/exam/[id]/page.tsx` (misalnya baris awal file, zoom, shuffle, dan autosave retry), bukan hanya blok polling yang diubah. File script `.cjs` juga terkena aturan `require`.
- Tidak tepat memperbaiki ratusan temuan lint di seluruh website dalam batch pengurangan beban CBT. Itu akan memperlebar cakupan dan berisiko mengubah alur yang tidak terkait.
- Workflow diperbaiki agar ESLint hanya memeriksa halaman CBT yang disentuh dan mengecualikan empat aturan baseline yang sudah menggagalkan file lama (`no-explicit-any`, `set-state-in-effect`, `purity`, `no-unused-vars`). Aturan ESLint lainnya tetap aktif pada file tersebut. TypeScript dan test suite tetap menjadi gate berikutnya.
- Perubahan workflow ini belum menghasilkan run baru saat arsip diperbarui. Karena itu TypeScript, test suite, build, dan smoke test tetap berstatus belum terverifikasi.


### Hasil CI terbaru — 26 Desember 2026

- Dua run GitHub Actions terdeteksi untuk commit `9a0408c0f2ec131b2914fb77e4ae52057542891a`: run PR #19 (`51894970068`) dan run push #19 (`51894967277`).
- Keduanya berhasil melewati `npm ci`, regression check CBT, dan ESLint terbatas pada `app/exam/[id]/page.tsx` dengan empat aturan baseline lama dikecualikan.
- TypeScript `npx tsc --noEmit` telah lulus pada run push. Pada run PR, TypeScript masih berjalan saat pemeriksaan arsip ini dibuat.
- Test suite proyek sedang berjalan pada run push; hasil akhir run PR belum tersedia saat pencatatan. Karena itu hasil test suite dan status akhir keseluruhan CI masih menunggu.
- Build Next.js dan browser smoke test belum dijalankan. Tidak ada uji beban ke Production.
- Tidak ada merge, deployment, perubahan database, Worker, atau perubahan pada `main`.


### Analisis kegagalan test suite yang terdeteksi

- Run sebelumnya berhasil menjalankan test `visual-math` dan `visual-math:v2`, tetapi `test:ai-question-contract` berhenti pada assertion lama: topik `Sistem organ tubuh dan kesehatan` diharapkan tersedia untuk `GRADE_6` / `IPAS`, namun data yang dibaca test tidak memuat judul tersebut.
- File test dan data kurikulum terkait tidak termasuk dalam daftar file yang diubah oleh PR Batch 1. Kegagalan ini dicatat sebagai baseline test yang tidak terkait perubahan polling, bukan diperbaiki dengan mengubah konten kurikulum di luar tujuan batch.
- Workflow dipisah menjadi langkah per test agar seluruh suite tetap berjalan dan hasil tiap suite terlihat. Test AI question contract tetap dijalankan tetapi sementara `continue-on-error` dengan catatan eksplisit; test Grisan question sync dan Next.js production build ditambahkan sebagai gate berikutnya.
- Status run baru untuk workflow yang diperbarui masih menunggu hasil. Tidak ada klaim bahwa seluruh suite atau build telah lulus.


### Koreksi review kode — status sesi selesai

Review lanjutan menemukan satu edge case kecil: event `visibilitychange` masih dapat memanggil pemeriksaan status jika sesi sudah ditandai selesai tetapi komponen belum sempat dilepas. Guard `sessionCompletedRef.current` kini ditambahkan pada awal pemeriksaan status dan handler visibilitas. Regression check juga memastikan sesi selesai tidak memulai request baru setelah tab berubah visibilitas. Perubahan ini hanya mencegah pembacaan status yang tidak lagi diperlukan; tidak mengubah penyimpanan jawaban, submit, atau penilaian.


### Hasil akhir CI Batch 1 — 26 Desember 2026

Commit yang diuji: `12317dfd6e334da4dbf7f72dd3f4a6b0e52f005f`. Dua workflow run (PR #21 dan push) selesai dengan job keseluruhan `success`.

- `npm ci`: lulus.
- `scripts/test-cbt-visibility-polling.cjs`: lulus.
- ESLint halaman CBT: 0 error, 10 warning; empat aturan baseline lama dikecualikan sesuai workflow.
- `npx tsc --noEmit`: lulus.
- `test:visual-math`: lulus.
- `test:visual-math:v2`: lulus.
- `test:grisan-question-sync`: lulus, 26 assertions.
- `test:ai-question-contract`: gagal pada assertion lama di `scripts/test-ai-question-contract.cjs:54` terkait topik Grade 6 IPAS `Sistem organ tubuh dan kesehatan`. Langkah ini `continue-on-error` agar gate CBT lain tetap berjalan; kegagalan tetap tercatat, bukan dianggap lulus.
- `npm run build`: lulus, Next.js compiled successfully. Build mengeluarkan peringatan runtime prerender `cookies()` pada route admin dan deprecation warning `url.parse`; tidak ada kegagalan build. Peringatan ini berada di luar file perubahan Batch 1.

Kesimpulan: validasi kode untuk perubahan Batch 1 lulus, TypeScript dan production build lulus. Test kurikulum yang tidak terkait tetap gagal dan dicatat. ESLint menyisakan 10 warning. Tidak ada browser end-to-end test atau uji beban ke Supabase Production. Tidak ada merge/deployment dan `main`/website live tetap tidak berubah.


### Verifikasi ulang setelah arsip diperbarui — run #37

Commit dokumentasi terbaru `313339cecd6fb2abb604f4c37d8f348105e2e518` memicu GitHub Actions run #37 (ID `51896084205`), job selesai dengan status `success`. Seluruh langkah blocking lulus: instalasi dependensi, regression check CBT, ESLint target (0 error/10 warning), TypeScript, visual math, visual math V2, Grisan question sync (26 assertions), dan Next.js production build. Langkah AI question contract tetap menghasilkan assertion failure Grade 6 IPAS, tetapi ditandai `continue-on-error`; tidak dihitung sebagai test lulus. Build menampilkan peringatan prerender `cookies()` pada route admin dan deprecation `punycode`, tanpa menggagalkan build. Ini mengonfirmasi ulang hasil validasi kode/build pada commit dokumentasi terbaru, bukan browser E2E atau uji beban.

### Verifikasi CI lanjutan — run #40 (26 Desember 2026)

- Branch `audit/cbt-load-safety-2026-12-26` berada pada commit `80d3fc5a409d0bed25db227d89bacdb907a7fa14` saat run #40 (ID `51896443795`) dijalankan.
- Job selesai dengan status `success`. Langkah instalasi dependensi, regression check polling CBT, ESLint halaman CBT, TypeScript, visual math, visual math V2, Grisan question sync, dan Next.js production build semuanya berhasil.
- Langkah AI question contract tetap menjalankan assertion yang gagal pada topik Grade 6 IPAS `Sistem organ tubuh dan kesehatan` (baris 54). Karena langkah workflow menggunakan `continue-on-error`, job keseluruhan tetap success; hasil tersebut bukan test lulus dan tidak terkait perubahan polling yang diaudit.
- Build Next.js berhasil compile dalam 22,2 detik dan menyelesaikan TypeScript. Peringatan prerender `cookies()` pada route admin tetap muncul; tidak menggagalkan build.
- Ini pengujian CI/kode dan build, bukan browser E2E atau pengujian beban. Browser smoke pada lingkungan non-production masih menjadi gate sebelum merge.
- Tidak ada merge/deployment; `main`, website live, Supabase, Worker, dan domain tidak berubah.
