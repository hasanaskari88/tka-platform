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

Dokumen ini merupakan audit statis terhadap kode main. Belum ada perubahan kode pada batch ini. Belum dilakukan build, TypeScript, ESLint, browser test, ataupun pengujian beban untuk perubahan visibilitas karena lingkungan sandbox tidak berhasil dipulihkan pada sesi ini. Tidak ada klaim bahwa tes tersebut lulus.

## Larangan deployment

Jangan merge atau deploy perubahan kode yang belum melewati pemeriksaan:
1. unit/regression test untuk timer, visibility, single-flight, dan backoff;
2. ESLint pada file berubah;
3. TypeScript `tsc --noEmit`;
4. Next build;
5. browser smoke untuk tab visible/hidden, reconnect, pause/resume, force-submit, dan autosave;
6. verifikasi bahwa tidak ada request polling ketika tab tersembunyi dan hanya satu request saat kembali terlihat.

Supabase Production/Test tidak boleh dipakai sebagai target load test.
