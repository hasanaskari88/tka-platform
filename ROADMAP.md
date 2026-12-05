# ROADMAP TKA PLATFORM — PRODUCTION (MAIN)

Pembaruan: 29 November 2026  
Repository: `hasanaskari88/tka-platform`  
Branch Production: `main`  
URL Production: https://grisan.vercel.app/

Dokumen ini adalah **satu-satunya catatan utama untuk kondisi Production**. Dokumen `ROADMAP.md` pada branch `homepage-arcade-catalog` adalah satu-satunya catatan utama pengembangan/Preview. Jangan membuat roadmap atau checklist paralel per fitur/batch.

## 1. Tujuan dan aturan perubahan Production

Production adalah versi layanan yang digunakan siswa dan guru. Prioritasnya stabilitas, integritas jawaban/nilai, keamanan akses, dan ketersediaan fungsi pembelajaran.

1. Tidak ada perubahan kode Production tanpa persetujuan eksplisit pengguna.
2. Tidak ada merge PR, deployment, rollback, atau perubahan konfigurasi Production tanpa persetujuan eksplisit.
3. Tidak ada perubahan database: schema, migration, RLS, policy, grant, function, trigger, maupun data tanpa persetujuan khusus.
4. Perubahan yang sedang disiapkan untuk Preview tidak otomatis menjadi bagian Production.
5. Catatan kosmetik, fitur tambahan, dan saran baru masuk ke roadmap Preview/backlog; tidak langsung dikerjakan di Production.
6. Sebelum perubahan apa pun, periksa catatan ini dan roadmap Preview untuk memastikan status, keputusan, dan QA terdahulu. Jangan mengulang pekerjaan yang sudah selesai tanpa alasan baru.
7. Setelah rilis atau QA dikonfirmasi, perbarui dokumen ini dengan commit/deployment dan hasil sebenarnya.

## 2. Status Production terkini

| Komponen | Status |
|---|---|
| Branch | `main` |
| Commit | `924a1b4895f911f7c4d6307474e79926aef2084e` |
| Commit message | `fix: make CBT session recovery resilient` |
| Deployment | READY |
| Deployment ID | `dpl_4VCs1NvSD5KV9ZuoTnCd3mWsKgkh` |
| URL utama | https://grisan.vercel.app/ |
| Region | `iad1` |

### Pembaruan dokumentasi 10 November 2026

- [x] File Production `ROADMAP.md` dibuat pada commit `00d620881aa76e5c42fd7776411a86b02ca536a9`.
- [x] Vercel mendeteksi commit dokumentasi, tetapi deployment otomatis berstatus CANCELED karena konfigurasi *Ignored Build Step*; tidak ada build aplikasi baru.
- [x] Deployment READY sebelumnya untuk commit CBT tetap menjadi deployment Production aktif; pembaruan ini hanya menambah dokumentasi, bukan mengubah kode aplikasi.

## 3. Fungsi Production yang telah dikonfirmasi

### WYSIWYG editor soal

- [x] Editor WYSIWYG untuk teks soal, pilihan, kunci, dan pembahasan telah masuk Production melalui rilis sebelumnya.
- [x] QA pengguna mencakup tampilan siswa, koreksi guru, ringkasan, cetak, ekspor, pengerjaan ujian, dan penilaian essay manual.
- [x] Teks, rumus, gambar/diagram, crop, wrap, resize, simpan, dan buka ulang telah dinyatakan berjalan normal dalam cakupan pengujian.
- [x] Font Arab dan Aksara Jawa telah diuji di halaman font test dan tampil dengan benar.
- [ ] Dokumen Word yang sangat panjang belum diuji; ini bukan blocker untuk fungsi editor yang sudah lulus.
- [ ] Detail kunci matriks pada ekspor daftar soal Excel belum disempurnakan; sebelumnya dinyatakan bukan prioritas.

**Aturan:** jangan mengulang QA editor yang sudah lulus jika kode terkait tidak berubah. Jika ada perubahan editor di kandidat Preview, uji hanya area yang terdampak dan kompatibilitas yang relevan.

### CBT dan pemulihan sesi

- [x] Perbaikan pemulihan sesi CBT masuk ke `main` melalui commit `924a1b4895f911f7c4d6307474e79926aef2084e`.
- [x] Polling sesi tidak lagi memanggil verifikasi login berulang setiap tiga detik.
- [x] Ketika sesi sementara tidak ditemukan, jawaban lokal tidak langsung dihapus dan halaman tidak otomatis memaksa navigasi ulang.
- [x] Ditambahkan tampilan pemulihan/error dan penanganan status sesi.
- [x] Deployment Production berhasil berstatus READY.
- [x] Pengguna telah menyelesaikan pengujian langsung dan mengonfirmasi sesi normal serta jawaban tidak hilang.

**Keputusan:** CBT dinyatakan normal berdasarkan pengujian pengguna. Jangan mengubah atau mengulang pengujian CBT tanpa bukti masalah baru atau perubahan kode yang berdampak.

## 4. Garis kerja pengembangan berikutnya

Pengembangan fitur berikutnya dilakukan melalui branch Preview, bukan langsung di Production.

### Prioritas pengembangan pertama — Dashboard Admin dan Live Monitor

Status: **sedang disiapkan di roadmap Preview; belum menjadi perubahan Production.**

Arah yang sedang dievaluasi:
- Ringkasan dashboard admin dan informasi tindak lanjut yang mudah dibaca.
- Informasi ujian/sesi yang belum selesai dan essay yang belum dinilai jika tersedia pada perubahan lokal dan query aman.
- Filter kategori dan akses cepat menuju Live Monitoring.
- Utamakan UI, navigasi, dan keterbacaan.
- Hindari perubahan schema, RLS, RPC, XP, scoring, dan alur CBT kecuali ada temuan nyata dan persetujuan khusus.

Rincian inventaris file dan keputusan batch disimpan hanya di `ROADMAP.md` pada branch Preview. Setelah kandidat Preview disetujui dan benar-benar dirilis ke Production, bagian ini diperbarui dengan versi dan hasil aktual.

### Kelompok pengembangan berikutnya

| Area | Status Production | Arah keputusan |
|---|---|---|
| Practice Mode | Belum ada rilis baru yang disetujui dari paket Preview | Evaluasi di Preview setelah Batch 1 |
| Maze dan Flashcard | Perubahan Preview bergantung pada pemeriksaan migration progres | Jangan rilis sebelum dependensi database diverifikasi dan disetujui |
| Import DOCX | Dinonaktifkan secara sengaja pada UI import | Tetap nonaktif sampai pengguna memutuskan membuka kembali pekerjaan ini |
| Google Drive upload | Integrasi sedang disiapkan/ditinjau di jalur pengembangan | Jangan uji atau ubah koneksi/token Production tanpa rencana dan persetujuan |
| Penyempurnaan ekspor | Ada catatan non-kritis dari QA sebelumnya | Masuk backlog, bukan blocker |

## 5. Catatan yang sengaja tidak dikerjakan di Production

- DOCX import tidak diaktifkan hanya karena parser DOCX masih ada di file.
- Tidak menjalankan migration dari branch Preview ke database Production.
- Tidak melakukan uji tulis akun, impor massal, atau upload Drive menggunakan data nyata tanpa rencana aman.
- Tidak mengubah penilaian, kunci jawaban, XP, badge, atau penyimpanan jawaban sebagai bagian dari penyempurnaan visual.
- Tidak memasukkan permintaan fitur baru ke Production sebelum dievaluasi dan diuji di Preview.

## 6. Komitmen proses pengembangan

Asisten berkomitmen untuk:
1. Membaca roadmap Production dan Preview sebelum memberi arahan atau melakukan tindakan pada proyek.
2. Menerima file/saran Codespace satu per satu, mengaudit dan mencatat terlebih dahulu; bukan langsung mengubah.
3. Menilai kepentingan, alasan, arah pengembangan, dependensi, dan risiko setiap temuan.
4. Menyimpan hal yang belum prioritas sebagai backlog rinci pada satu roadmap Preview agar tidak perlu ditanyakan ulang.
5. Tidak mengklaim telah membaca file lokal yang belum diberikan.
6. Tidak membuat branch baru atau dokumen roadmap paralel.
7. Meminta persetujuan sebelum perubahan kode, operasi database, merge, dan rilis Production.
8. Memperbarui kedua roadmap ketika keputusan/status lintas jalur berubah.
9. Memakai bukti QA yang sudah ada; tidak meminta pengguna mengulang pengujian yang tidak terdampak.
10. Melaporkan dengan jujur apa yang sudah diperiksa, diubah, diuji, dan apa yang belum.

## 7. Riwayat perubahan Production

| Tanggal | Commit / perubahan | Hasil |
|---|---|---|
| 10 Nov 2026 | CBT session recovery — `924a1b4895f911f7c4d6307474e79926aef2084e` | Deployment READY; pengujian pengguna normal dan jawaban tidak hilang |
| Sebelumnya | WYSIWYG question editor | QA pengguna dinyatakan normal sesuai catatan `docs/EDITOR-CHANGELOG.md` |

## 8. Status keputusan rilis saat ini

**Production stabil berdasarkan status dan pengujian yang telah dilaporkan. Tidak ada batch perubahan Production yang sedang disetujui.**

Pekerjaan berikutnya adalah inventaris dan persiapan Batch 1 di Preview. Setelah Preview selesai diuji, keputusan rilis Production akan diminta secara terpisah. Pembuatan atau pembaruan dokumen roadmap tidak berarti persetujuan merge fitur Preview.

---

Terakhir diperbarui: 10 November 2026.  
Dokumen ini hanya diubah ketika status Production, keputusan rilis, atau komitmen lintas jalur berubah.


## 9. Sinkronisasi roadmap dan riwayat rilis — 10 November 2026

### Fungsi utama roadmap Production

Dokumen ini menjadi catatan versi aplikasi yang benar-benar sudah dirilis. Setiap deployment Production yang membawa perubahan aplikasi harus menambahkan satu entri riwayat rilis/batch yang berisi:
- tanggal dan nama/nomor batch;
- commit SHA Production sebelum dan sesudah rilis;
- deployment ID, status, dan URL deployment/alias Production;
- daftar file yang berubah atau tautan perbandingan commit;
- ringkasan fitur/perbaikan yang benar-benar masuk;
- dependensi dan keputusan khusus (misalnya database/API) yang telah disetujui;
- hasil build dan QA yang benar-benar dilakukan, termasuk pengujian pengguna;
- catatan rollback atau tindak lanjut jika ada.

Deployment dokumentasi saja dicatat sebagai pembaruan dokumentasi dan **tidak** dihitung sebagai rilis aplikasi. Status build READY tidak otomatis berarti runtime lulus QA.

### Hubungan dengan roadmap Preview

- `main/ROADMAP.md` adalah catatan Production dan riwayat rilis.
- `homepage-arcade-catalog/ROADMAP.md` adalah catatan Preview, inventaris file, perbedaan branch, batch aktif, dan backlog.
- Setelah setiap rilis Production, kedua roadmap diselaraskan: item yang terbukti masuk Production ditandai dirilis dengan commit/deployment; item yang belum masuk tetap terbuka di Preview.
- Sebelum menyetujui rilis, catat snapshot SHA HEAD kedua branch, merge base, ahead/behind, dan daftar file yang berbeda. Jangan hanya mengandalkan nomor commit atau status PR.
- Perbedaan branch harus dianalisis dari kedua sisi. Jika branch diverged, periksa commit Production yang belum ada di Preview dan perubahan Preview yang belum ada di Production untuk mencegah penimpaan atau konflik.
- Inventaris per file mencatat versi Production, versi Preview, perilaku, perbedaan, dependensi, risiko, keputusan batch, dan status QA. Kode lokal Codespace hanya ditambahkan setelah benar-benar diberikan/dapat diakses.

### Snapshot rekonsiliasi GitHub — 10 November 2026

| Item | Nilai terverifikasi |
|---|---|
| HEAD Production | `main` — `22f0f005921dcc5bc3e2f595951e3dc11de394e7` |
| HEAD Preview | `homepage-arcade-catalog` — `fd4988e8434364342223e2ea1eb931084210f4a7` |
| Status branch | Diverged |
| Preview ahead / behind | 176 commit ahead, 3 commit behind |
| File berbeda | 30 |
| Merge base | `9979e3523e3d296d51cb1b650c97e1f9edebac27` |

**Catatan:** snapshot ini menunjukkan posisi GitHub saat audit, bukan status Codespace lokal. Perbedaan tiga commit Production yang belum ada di Preview harus diperiksa sebelum menyusun kandidat rilis berikutnya.

### Riwayat deployment aplikasi

Belum ada rilis aplikasi baru yang disetujui pada pembaruan roadmap ini. Status Production yang berlaku tetap deployment CBT READY pada commit `924a1b4895f911f7c4d6307474e79926aef2084e` seperti tercatat di bagian 2 dan 7. Commit `22f0f005921dcc5bc3e2f595951e3dc11de394e7` adalah pembaruan dokumentasi roadmap; bukan bukti deployment aplikasi baru.

### Status audit dashboard

File `app/admin/page.tsx` Preview telah dibandingkan dengan Production pada 10 November 2026. Perubahan dashboard dicatat sebagai kandidat Batch 1 di roadmap Preview. Belum ada perubahan aplikasi atau rilis Production yang dilakukan.


### Status Preview Batch 1 — 10 November 2026

- Implementasi awal Dashboard Admin dan Live Monitor telah dilakukan hanya pada branch `homepage-arcade-catalog`; tidak ada perubahan pada Production.
- Build Preview untuk commit `0c008ba0a1c52a5326c2ef64d746f330a24e8918` berstatus READY (deployment `dpl_Dd5XveAWQrPnon4hjiLbY8FtATpV`).
- QA browser masih menunggu konfirmasi pengguna. Batch 1 belum dianggap lulus QA dan belum menjadi kandidat rilis Production.
- Rincian file, commit, koreksi build, dan checklist QA tetap diarsipkan pada `homepage-arcade-catalog/ROADMAP.md`.


## Penilaian kandidat rilis Preview — 10 November 2026

- Audit terbaru membandingkan `main` dengan `homepage-arcade-catalog`: branch diverged, Preview 193 commit ahead dan 5 commit behind; terdapat 31 file berbeda pada snapshot audit.
- Tidak ada merge/push ke Production yang dilakukan. Batch 1 Dashboard Admin + Live Monitor masih menunggu QA browser dan belum siap dirilis.
- Homepage, Admin, dan Practice mungkin dirilis bertahap, tetapi merge seluruh branch Preview tidak aman. Homepage bergantung pada perubahan CSS global; Admin Preview jauh lebih ringkas daripada Admin Production sehingga fitur Production harus direkonsiliasi; Practice bergantung pada halaman detail, mesin game, dan migration/RPC progres Practice.
- Migration `20261108000100_practice_attempt_progress.sql` belum ada di Main dan mengubah kolom serta RPC terkait progres/XP. Tidak boleh diterapkan di Production tanpa audit dan persetujuan database terpisah.
- Rekomendasi: siapkan kandidat terpisah untuk (A) Homepage + CSS terpilih, (B) Admin hasil rekonsiliasi fitur Production, dan (C) Practice sebagai paket frontend/backend yang ditinjau tersendiri. Rekonsiliasi 5 commit Main yang tertinggal sebelum menyiapkan merge.
- Rincian file, SHA, dependensi, dan risiko dicatat pada `homepage-arcade-catalog/ROADMAP.md`. Status Production dan database tidak berubah.


### Pembaruan snapshot sebelum persiapan Kandidat A — 10 November 2026

- Pemeriksaan ulang setelah pembaruan roadmap menunjukkan branch telah berubah: `homepage-arcade-catalog` sekarang **194 commit ahead dan 6 commit behind** dari `main`; status tetap `diverged`; merge base `9979e3523e3d296d51cb1b650c97e1f9edebac27`.
- Perbandingan masih menunjukkan 31 file berbeda, termasuk Admin, Practice, CSS global, tiga migration, API, komponen game, dan dokumentasi. Perubahan angka dari snapshot sebelumnya disebabkan commit dokumentasi yang baru masuk ke kedua branch.
- Kandidat A tetap dibatasi pada Homepage dan dependensi visual yang benar-benar diperlukan. PR langsung dari branch Preview saat ini akan mencakup perubahan lain yang belum disetujui, sehingga **tidak dibuat**.
- Belum ada branch baru atau PR kandidat karena proses proyek saat ini menetapkan tidak membuat branch baru. Menyiapkan PR terisolasi membutuhkan pengecualian eksplisit untuk membuat branch rilis sementara; alternatif push langsung ke `main` tidak direkomendasikan untuk rilis ini.
- Tidak ada kode aplikasi, database, deployment, atau konfigurasi Production yang diubah.


## Keputusan proses yang ditegaskan pengguna — 10 November 2026

Keputusan ini **menggantikan usulan sebelumnya** tentang pembuatan branch rilis sementara untuk Kandidat A.

- Tidak membuat branch baru, branch sementara, atau branch perantara. Jangan meminta pengecualian untuk aturan ini lagi.
- Pekerjaan lanjutan Kandidat A (Homepage) tetap dilakukan langsung pada branch Preview yang sudah ada: `homepage-arcade-catalog`.
- Tidak membuat PR/merge ke `main` sebagai bagian dari pekerjaan Preview ini. Production tetap tidak disentuh; rilis ke Production hanya dibahas jika pengguna kemudian memintanya secara eksplisit.
- Jangan menyalin seluruh Preview ke `main`, jangan melakukan push langsung ke `main`, dan jangan mencoba mengakali perbedaan branch dengan membuat jalur rilis lain.
- Catatan keputusan disisipkan di roadmap yang sudah ada. Jangan membuat roadmap, arsip, atau checklist baru untuk keputusan ini.
- Snapshot pembandingan terbaru saat catatan ini ditulis: Preview `fa4722737228087fb531ccc7f7f45a0e924ff5ef`; Main `e34abf3f8383a028b66c5c2e1cba7c7216660267`; status `diverged`; Preview 195 commit ahead dan 7 commit behind; merge base `9979e3523e3d296d51cb1b650c97e1f9edebac27`. Angka ini hanya snapshot, bukan alasan untuk membuat branch tambahan.
- Semua pengembangan berikutnya yang dimaksud pengguna dilakukan di Preview yang sama, dengan cakupan yang sudah disepakati. Perubahan database dan Production tetap memerlukan persetujuan khusus.

**Instruksi operasional:** sebelum perubahan berikutnya, baca kedua roadmap, periksa HEAD Preview terkini, lalu kerjakan hanya di `homepage-arcade-catalog`. Perbarui roadmap yang sama setelah tindakan nyata. Jangan mengulang pertanyaan tentang branch sementara.


## Keputusan alur kerja terbaru — 10 November 2026

Keputusan ini menggantikan instruksi lama yang mewajibkan semua pekerjaan baru masuk Preview terlebih dahulu atau melarang push selektif langsung ke `main`.

- `main` adalah acuan utama aplikasi dan tempat rilis/pengujian untuk perubahan kecil dengan risiko rendah.
- Perubahan kecil, terisolasi, tanpa dampak database, autentikasi, scoring, penyimpanan jawaban, alur CBT, atau dependensi lintas fitur boleh dikerjakan langsung pada `main` setelah ruang lingkupnya jelas. Build dan QA dilakukan pada deployment Production setelah perubahan masuk; pantau hasilnya dan perbaiki segera bila deployment/error ditemukan.
- Perubahan besar atau berisiko — termasuk perubahan lintas halaman, CSS global, arsitektur, autentikasi, alur ujian/nilai/jawaban, API penting, dan dependensi database — tetap direncanakan serta diuji di branch Preview `homepage-arcade-catalog` sebelum dipertimbangkan untuk rilis.
- Preview berfungsi sebagai ruang rencana, inventaris, dan persiapan batch; tidak perlu menampung perbaikan kecil yang aman. Jangan menambah pekerjaan Preview hanya demi mengikuti alur yang kaku.
- Pertahankan hanya dua branch yang ada: `main` dan `homepage-arcade-catalog`. Jangan membuat branch baru atau branch perantara.
- Jangan merge seluruh PR #2 secara otomatis. Pilih hanya file/commit yang memang disetujui; jaga perubahan Production yang tidak terkait. Perubahan database tetap memerlukan persetujuan khusus.
- Arsipkan perubahan pada dokumen yang sudah ada: `main/ROADMAP.md` mencatat rilis yang benar-benar masuk Production; `homepage-arcade-catalog/ROADMAP.md` mencatat rencana, inventaris, risiko, dan batch Preview. Riwayat editor tetap di `docs/EDITOR-CHANGELOG.md`. Jangan membuat dokumen arsip/roadmap/checklist baru.
- Setiap catatan rilis penting mencantumkan tanggal, alasan, file/area, commit sebelum-sesudah, deployment/status, hasil build, QA yang dilakukan, dan tindak lanjut/rollback bila ada. Bedakan tegas antara build READY dan QA runtime yang lulus.
- Persetujuan pengguna pada percakapan 10 November 2026 mencakup jalur push selektif langsung ke `main` untuk perubahan kecil/risiko rendah. Persetujuan ini bukan izin umum untuk migration/database, perubahan besar, atau mengganti seluruh branch Preview.

**Prioritas operasional:** jangan menambah fitur baru ke Preview sebelum ada kebutuhan batch yang jelas. Untuk setiap permintaan berikutnya, klasifikasikan risiko terlebih dahulu dan pilih jalur paling pendek yang aman.


## Protokol eksekusi cepat dan pengamanan rilis — 10 November 2026

Protokol ini adalah instruksi operasional default untuk pekerjaan berikutnya; asisten harus menerapkannya tanpa meminta pengguna mengulang aturan.

### Jalur cepat perubahan berisiko rendah
1. Audit singkat perubahan yang diminta: file terdampak, dependensi/import, dampak data/API, dan kemungkinan regresi.
2. Jika perubahan benar-benar kecil dan terisolasi, tidak menyentuh database/migration/RLS, auth/role, scoring/nilai, penyimpanan jawaban, timer/sesi CBT, atau alur proktor, kerjakan langsung pada `main` tanpa Preview dan tanpa branch baru.
3. Periksa diff sebelum commit. Hindari refactor atau format massal yang tidak diperlukan.
4. Commit perubahan terfokus ke `main`. Integrasi Git Vercel yang sudah terhubung menjadi jalur deployment otomatis; jangan membuat deployment manual kedua kecuali diperlukan untuk pemulihan.
5. Pantau status deployment yang cocok dengan SHA commit. Pastikan alias Production tetap menunjuk deployment READY. Setelah build READY, lakukan smoke test sesuai area yang berubah; READY bukan pengganti QA runtime.
6. Jika build gagal, deployment tidak menjadi rilis READY; baca log, perbaiki penyebab pada `main` dengan commit koreksi terfokus, lalu verifikasi ulang. Jika runtime bermasalah setelah rilis, hentikan perubahan lain, gunakan deployment READY sebelumnya sebagai kandidat rollback, dan minta/ikuti persetujuan pengguna untuk rollback bila tindakan diperlukan.
7. Catat commit, deployment, hasil pemeriksaan, smoke test, dan tindak lanjut pada roadmap Production yang sama.

### Gerbang wajib ke Preview / persetujuan khusus
- Perubahan banyak file, lintas halaman, CSS global/layout, dependency besar, auth/security, API kontrak, data siswa, CBT/penilaian/jawaban, atau fitur baru yang kompleks harus disiapkan dan diuji di Preview.
- Semua migration, SQL, schema, RLS/policy/grant/function/trigger, perubahan data, dan operasi pada koneksi Google Drive/akun nyata memerlukan audit serta persetujuan khusus terpisah.
- Jangan menyalin seluruh Preview atau merge PR #2 secara otomatis. Pilih perubahan yang telah disetujui dan pertahankan perbaikan khusus Production.
- Jangan menambah branch, membuat arsip/roadmap/checklist baru, atau menjalankan deployment manual ganda tanpa alasan.

### Status otomatisasi yang diperiksa
- Project Vercel `grisan` terhubung dengan deployment Git untuk branch `main`; riwayat deployment memperlihatkan commit dokumentasi `e8f017a` otomatis menghasilkan deployment Production yang berstatus CANCELED karena perubahan hanya dokumentasi/konfigurasi Ignored Build Step. Ini bukan build aplikasi yang gagal.
- Deployment aplikasi READY terakhir yang terverifikasi tetap commit CBT `924a1b4895f911f7c4d6307474e79926aef2084e`, deployment `dpl_4VCs1NvSD5KV9ZuoTnCd3mWsKgkh`, alias `grisan.vercel.app`.
- Belum ada GitHub Actions workflow pada lokasi `.github/workflows` yang dapat diakses/ditemukan dalam pemeriksaan ini; branch protection juga tidak dapat dibaca melalui integrasi saat ini. Karena itu jangan mengklaim CI gate atau perlindungan branch sudah aktif.
- Keputusan percepatan: manfaatkan Git-to-Vercel auto deployment yang sudah ada terlebih dahulu. Jangan menambahkan workflow CI/deploy yang membutuhkan token/secret atau men-deploy ulang secara paralel sebelum konfigurasi, hak akses, dan kebutuhan build diverifikasi. Otomatisasi tambahan harus menjadi pemeriksaan kualitas/health check yang tidak dapat mengubah data atau mempromosikan deployment tanpa izin.

**Prinsip utama:** jalur tercepat yang aman adalah satu commit terfokus ke `main` → satu deployment otomatis Vercel → verifikasi status dan smoke test → arsipkan hasil. Kecepatan tidak boleh mengorbankan stabilitas situs dan integritas jawaban/nilai.


### Hasil pemeriksaan akses branch — 10 November 2026

- Endpoint GitHub branch menunjukkan `main.protected = false`; required status checks belum dikonfigurasi. Integrasi yang tersedia dapat membaca status ini, tetapi tidak memiliki akses untuk mengubah aturan proteksi branch.
- Artinya, push langsung ke `main` memang dapat dilakukan sesuai jalur cepat yang disetujui, tetapi belum ada pemeriksaan GitHub yang memblokir commit bermasalah sebelum Vercel mulai membangun. Karena itu, pemeriksaan diff sebelum commit dan pemantauan deployment/smoke test setelah commit menjadi wajib.
- Jangan mengaktifkan proteksi yang mewajibkan PR tanpa keputusan baru, karena itu akan bertentangan dengan jalur langsung ke `main` yang baru disepakati.
- Tidak ada perubahan kode aplikasi atau konfigurasi branch protection dalam pemeriksaan ini.


## Koreksi keputusan dan komitmen kerja terbaru — 10 November 2026

Catatan ini menegaskan maksud pengguna dan **mengoreksi asumsi audit sebelumnya**. Jangan mengulang asumsi yang keliru pada sesi berikutnya.

### Makna perubahan Admin di Preview
- Perubahan Admin pada Preview dimaksudkan sebagai **penataan ulang/redistribusi fitur ke halaman-halaman baru**, bukan menghapus kemampuan Admin Production.
- Dashboard yang lebih ringkas bukan bukti bahwa fitur lama hilang. Sebagian fungsi pengelolaan dipindahkan ke halaman khusus (misalnya Bank Soal, Konten Website, Data Peserta, Practice, Raport, dan Pengaturan Dokumen) agar dashboard menjadi pusat ringkasan dan pintasan.
- Saat membandingkan Main dengan Preview, periksa keseluruhan alur dan seluruh halaman tujuan, bukan hanya membandingkan satu file `app/admin/page.tsx`. Jika satu komponen tidak lagi berada di dashboard, telusuri apakah fungsinya tersedia/lebih lengkap pada halaman baru atau komponen lain.
- Jangan menyimpulkan fitur Production terhapus hanya karena tidak tampak pada file dashboard Preview. Catat pemetaan: fungsi lama → lokasi baru → bukti implementasi → status. Nyatakan sebagai benar-benar hilang hanya setelah menelusuri seluruh halaman/route/komponen terkait dan memastikan tidak ada pengganti.
- Pengguna telah meminta pekerjaan Preview yang sudah dicoba/dibangun dimanfaatkan; jangan mengabaikan hasil uji atau meminta pengguna mengulang dari awal. Gunakan riwayat commit, deployment READY, catatan QA, serta perbandingan kode sebagai bukti yang tersedia. Bedakan dengan jujur bagian yang sudah diuji dari yang belum.

### Cara kerja yang dipercepat — Preview sebagai sumber, bukan gerbang wajib
1. `main` adalah tujuan utama rilis. Untuk pekerjaan berikutnya, periksa hasil implementasi terbaru di `homepage-arcade-catalog` dan riwayat QA/deployment yang sudah ada, lalu manfaatkan kode yang sudah selesai alih-alih membangun ulang.
2. Jika perubahan/halaman sudah dibuat dan dicoba di Preview, jalur default adalah **porting selektif langsung ke `main`**, termasuk penataan ulang Admin atau penambahan halaman baru. Tidak perlu mengulang tahap Preview atau meminta persetujuan ulang untuk pekerjaan yang sudah jelas diminta pengguna.
3. Jangan terlalu konservatif atau memperlambat rilis dengan audit berulang. Lakukan perbandingan yang terarah: route dan halaman, komponen yang dipakai, fungsi lama dan lokasi barunya, import/dependensi, kontrak data/API, serta kebutuhan migration. Fokus pada hal yang benar-benar dapat menyebabkan regresi.
4. Bila ada fitur yang tampak hilang dari satu halaman, cari penggantinya di halaman baru/komponen lain sebelum menyimpulkan kehilangan. Tujuan perubahan adalah menyusun ulang dan melengkapi pengalaman, bukan mengurangi kemampuan yang telah ada.
5. Pertahankan fitur Production yang tidak termasuk dalam penataan ulang; gabungkan dengan versi Preview bila memang masih diperlukan. Jangan mengganti file besar secara buta jika pemetaan menunjukkan ada kemampuan yang belum dipindahkan.
6. Setelah pemetaan singkat dan dependensi dipahami, kerjakan porting dalam batch yang masuk akal langsung pada `main`; jangan membuat branch atau PR baru. Gunakan hanya dua branch yang sudah ada.
7. Database migration/SQL, perubahan schema/RLS/policy/grant/function/trigger/data, kredensial, dan operasi akun/Google Drive nyata tetap memerlukan persetujuan khusus. Untuk area lain, jangan memakai label "berisiko" sebagai alasan otomatis untuk mengulang pekerjaan di Preview; pilih jalur terpendek yang didukung bukti.
8. Arsipkan kode sebelum perubahan melalui commit SHA stabil Git. Setelah perubahan lolos build dan QA, catat commit sebelum/sesudah, file/route yang dibawa, fungsi yang dipindah/dilengkapi, deployment ID/status, QA yang benar-benar dilakukan, dan tindak lanjut di roadmap yang sudah ada. Git adalah arsip kode lengkap; tidak perlu membuat salinan folder atau dokumen arsip baru.
9. Build/deployment READY bukan bukti semua fungsi runtime lulus. Namun jangan meminta pengujian ulang yang sudah tercatat dan tidak terdampak; lakukan smoke test hanya untuk alur yang berubah dan regresi yang relevan.

### Instruksi operasional untuk asisten
- Terapkan keputusan ini otomatis pada semua pekerjaan berikutnya tanpa meminta pengguna mengingatkan.
- Jangan menyatakan bahwa halaman Preview menghapus fitur Production sebelum menelusuri halaman baru yang menggantikannya.
- Jangan menyarankan mengulang pembuatan halaman yang sudah ada dan telah diuji di Preview.
- Prioritaskan hasil nyata yang cepat masuk `main`, dengan catatan versi yang rapi dan pemeriksaan yang proporsional.


## Porting Admin dari Preview ke Production — 10 November 2026

- **Sebelum:** `1391a3310cd8dacd9146a952e00bf7c54066071b`
- **Sesudah:** `d9881e4ed1c8d8f608aeec7e76cd02a25ed8a0eb`
- **Commit:** `feat(admin): reorganize dashboard and add dedicated admin pages`
- Porting selektif: `app/admin/page.tsx`, `app/admin/bank-soal/page.tsx`, `app/admin/konten/page.tsx`, `app/admin/pengaturan-dokumen/page.tsx`, `app/admin/peserta/[id]/page.tsx`, dan `app/admin/raport/page.tsx`.
- Fungsi dashboard yang dipindah ke halaman khusus: pengelolaan paket/soal/subtes, konten/pengumuman/materi, riwayat peserta, raport, dan pengaturan dokumen.
- Fitur Production yang tetap dipertahankan: halaman pengguna `/admin/users` beserta API Production, halaman Practice, Live Monitor, layout/admin guard, hasil ujian/penilaian, dan integrasi Google Drive. Tidak dilakukan penggantian massal terhadap API pengguna, library Supabase, CSS global, atau mesin game.
- **Batas database (status saat catatan 10 November, diperbarui 29 November 2026):** pada saat porting awal memang belum ada migration/SQL yang dijalankan. Sejak itu, dukungan Production untuk pengaturan dokumen dan penandatangan telah diterapkan melalui migration yang tercatat di bagian pengamanan akses tabel inti dan kebijakan guru di bawah; catatan lama ini tidak lagi menggambarkan status database saat ini.
- Build dan QA runtime belum dikonfirmasi pada saat pencatatan ini. Status commit bukan klaim bahwa seluruh halaman telah lulus QA.



## Otomatisasi sinkronisasi Main → Preview — 10 November 2026

- Workflow aktif: `.github/workflows/sync-main-to-preview.yml`.
- Tujuan: setiap push ke `main` otomatis menggabungkan perubahan Main ke `homepage-arcade-catalog`, tanpa membuat branch/PR tambahan.
- Perbaikan: percobaan pertama (`42713464301`) gagal karena konflik konten `ROADMAP.md`; log memastikan tidak ada konflik kode pada percobaan tersebut.
- Workflow diperbaiki pada commit `a6ec3b45519120c1b3b427515c660e3e27d8b999`: jika satu-satunya konflik adalah `ROADMAP.md`, pertahankan roadmap Preview karena dokumen itu menyimpan rencana dan QA Preview. Konflik file lain tetap menghentikan sinkronisasi agar tidak memilih kode secara otomatis.
- Eksekusi berhasil: run `42714873123`, job `129493670281`, status **success**.
- HEAD Main saat sinkronisasi: `a6ec3b45519120c1b3b427515c660e3e27d8b999`.
- HEAD Preview sebelum: `cb29aec2d6f7461ec7746b32e4e23b6a69325657`; sesudah: `267cc112fd59017943f1d2ce4b3ae5c8a24ece02`.
- Hasil verifikasi: Preview sudah memuat Main sebagai ancestor; compare menunjukkan `ahead 203 / behind 0`. Perubahan khusus Preview tetap dipertahankan.
- Workflow hanya menyinkronkan kode Git. Tidak menjalankan migration/SQL, mengubah data Supabase, mengubah token Google Drive, atau mempromosikan deployment Production.



## Promosi Preview ke Main dengan perlindungan alur peserta — 10 November 2026

- Strategi operasional disederhanakan: pengujian dilakukan sambil website digunakan; temuan dicatat dan perbaikannya langsung masuk ke `main`.
- Commit Main sebelum promosi: `1cd2679e4f913a43811803e3b8c0ac31b4e7143c`.
- Commit Preview yang dipromosikan: `dbee96b5245cb91462fb1e0ec3dcf3752fa92c63`.
- Commit merge Main: `b629e2794d34285bfd01b69bd01e3329969839ce`.
- Perubahan Preview lainnya dibawa ke Main sebagai satu merge Git, dengan riwayat kedua branch tetap tersambung.
- Untuk menjaga alur latihan peserta Production pada tahap pertama, empat file berikut dipertahankan persis dari Main sebelum promosi:
  - `app/practice/page.tsx`
  - `app/practice/[id]/page.tsx`
  - `components/games/FlashcardEngine.tsx`
  - `components/games/MazeGameEngine.tsx`
- Alur ujian peserta Production sudah berada pada versi Main yang tersinkron ke Preview sebelumnya; tidak ada file inti ujian peserta yang diganti dalam promosi ini.
- `ROADMAP.md` Main dipertahankan sebagai catatan rilis Production. Workflow mengembalikan roadmap Preview setelah sinkronisasi sehingga catatan QA Preview tidak hilang.
- File migration SQL yang ada di Preview ikut menjadi bagian repositori, tetapi **tidak dijalankan**. Tidak ada perubahan schema/RLS/data Supabase, token Google Drive, atau operasi akun eksternal.
- Verifikasi Git pascapromosi: Preview memuat Main sebagai ancestor (behind 0); dua commit di atas Main adalah sinkronisasi dan pemulihan roadmap Preview.
- Status deployment Vercel dan QA runtime alur ujian/latihan harus dicatat setelah hasil aktual tersedia. Merge commit bukan klaim bahwa seluruh aplikasi sudah lulus pengujian.
- Pola uji berjalan: lakukan smoke test satu siklus ujian dan satu siklus latihan; kumpulkan temuan dari penggunaan nyata; perbaiki langsung di Main; workflow otomatis menyinkronkan hasilnya ke Preview.


## Perbaikan dashboard tindak lanjut, Live Monitor, dan penilaian manual — 10 November 2026

**Status implementasi:** perubahan langsung pada `main`; menunggu hasil akhir deployment dan QA runtime.

- Commit sebelum perubahan: `b629e2794d34285bfd01b69bd01e3329969839ce`.
- Commit implementasi berurutan:
  - `3a0912fe0d29f6942b7636b2b0d30a41c07f37a3` — dashboard: menu samping yang dapat diciutkan, dropdown Perlu Ditindaklanjuti dan Live Monitor, penanda waktu sesi habis, serta tautan yang membawa ID sesi/peserta.
  - `1b8472130abda681fad02fac7a48ae3dc3b5fcd1` — halaman hasil: tautan dashboard dapat membuka tab penilaian dan modal peserta yang dipilih dengan filter essay.
  - `6b8af4b4fafa1b646ad4607721bd1ab8ecda7a0f` — Live Monitor: fokus dan sorot baris sesi dari parameter `sessionId`.
  - `bf28d6cba24f0495293530dc9b48eeefdac6be45` — footer global disembunyikan khusus pada halaman hasil/penilaian ujian.
- File berubah: `app/admin/page.tsx`, `app/admin/exam/[id]/results/page.tsx`, `app/admin/exam/[id]/monitor/page.tsx`, `components/Footer.tsx`.
- Timer sesi dashboard memakai durasi ujian, total jeda, jeda aktif, dan tambahan waktu; sesi kedaluwarsa hanya ditandai untuk tindak lanjut. Submit tetap manual melalui Live Monitor.
- Tidak ada perubahan scoring, penyimpanan jawaban, schema, migration, RLS, RPC, atau data Supabase.
- Build Vercel untuk commit terakhir sedang berjalan saat catatan ini dibuat; hasil TypeScript dan status READY belum dikonfirmasi. QA browser/runtime belum dilakukan.
- Setelah deployment selesai, verifikasi dashboard, buka-tutup kedua dropdown, menu samping desktop/mobile, tautan penilaian essay ke peserta yang benar, fokus sesi pada Live Monitor, submit manual, dan visibilitas tombol simpan tanpa footer.
- Tindak lanjut smoke-check Production sebelumnya tetap diparkir dan dilanjutkan setelah pekerjaan ini selesai.


### Koreksi build Footer — 10 November 2026

- Deployment pertama untuk perubahan Footer (`dpl_7G9bjrqTnQHuELAYuBbXYbzB6i9x`) gagal pada prerender karena `usePathname()` belum berada di dalam `Suspense`; ini bukan kegagalan TypeScript.
- Koreksi dibuat pada commit `52722b519299ae08cc718ee7882b8440c23eef47`: komponen Footer yang membaca pathname sekarang dirender di dalam `Suspense`.
- Deployment koreksi `dpl_2uK22YQkEU72UPaKmyYP6NEg9889` sedang dibangun ketika catatan ini diperbarui. Status akhir build dan alias Production belum terkonfirmasi.


### Hasil deployment dan smoke HTTP — 10 November 2026

- Koreksi Footer pada commit `52722b519299ae08cc718ee7882b8440c23eef47` berhasil dibangun oleh Vercel: deployment `dpl_2uK22YQkEU72UPaKmyYP6NEg9889`, status **READY**, alias `https://grisan.vercel.app/`.
- Smoke HTTP pada `https://grisan.vercel.app/` dan `https://grisan.vercel.app/admin` menghasilkan status **200 OK**.
- Halaman admin pada pemeriksaan HTTP masih menampilkan status awal pemeriksaan hak akses; ini bukan pengujian interaksi setelah login.
- Build dan TypeScript berhasil. QA browser setelah login untuk dropdown, sidebar, deep-link penilaian, fokus sesi Live Monitor, submit manual, dan tombol simpan masih perlu dilakukan pengguna. Karena itu fitur belum dinyatakan lulus QA runtime penuh.
- Commit dokumentasi roadmap setelah catatan ini tidak mengubah aplikasi; deployment dokumentasi mengikuti aturan *Ignored Build Step* yang sudah dicatat di atas.


## Tindak lanjut feedback dashboard dan sidebar global — 10 November 2026

**Temuan data Supabase (read-only; tidak ada data yang diubah):**
- Ujian: `a192ca93-7de5-406f-85cd-82e654149c70`, judul **Uji coba esay**, durasi 15 menit.
- Terdapat 2 sesi selesai untuk peserta Zeus (`budi`).
- Sesi `54b01971-8760-4c85-8da4-3b59798d38ff` (9 Nov 2026 21:04 UTC) memiliki 2 jawaban essay yang belum dinilai (`teacher_score IS NULL`).
- Sesi sebelumnya `ed03d417-3e86-4e6a-a379-d9519bb03482` sudah dinilai (skor 5 dan 3).
- Secara keseluruhan ada 12 soal essay/uraian, 4 baris jawaban essay, 2 jawaban belum dinilai pada 1 sesi.
- Penyebab teknis dashboard: query sebelumnya mengambil seluruh jawaban untuk seluruh sesi; tabel `answers` berisi 8.440 baris dan hasil REST dibatasi 1.000 baris per permintaan. Jawaban essay terbaru berisiko tidak masuk ke hasil query.
- Perbaikan: query dashboard sekarang mengambil jawaban hanya untuk ID soal essay/uraian, bukan semua jawaban dari semua sesi. Tidak ada perubahan nilai.

**Sidebar global:**
- `components/admin/AdminSidebar.tsx` dibuat sebagai komponen bersama.
- `app/admin/layout.tsx` memasang sidebar untuk semua halaman di bawah `/admin`; menu aktif mengikuti pathname, dapat diciutkan di desktop, dan menjadi navigasi ringkas di layar kecil.
- Sidebar dashboard lokal dihapus agar tidak tampil ganda.

**Commit kode:**
- `28314ae7a99f88d57e46f1fc9103c1ef787ea7f5` — komponen sidebar bersama.
- `7e79799c13f4cba805096da4fc9928ee30e7a178` — integrasi sidebar pada layout admin.
- `2723e31f1ad34e5c8d2cde68bf09868dbf38d278` — dashboard mengambil jawaban essay saja; juga menghapus sidebar lokal dashboard.
- `85a32628341d45cc6c014bccd7a638010013484c` — membungkus sidebar yang membaca pathname dengan Suspense.

**Deployment:**
- `dpl_Cy34g2vYWF1JqiFfYDeb6uCNLV4C` untuk commit `2723e31`: **READY**, alias `https://grisan.vercel.app`.
- `dpl_CqMPTJmB3z6McgobvthZrWhp166D` untuk commit `85a3262`: build sedang berjalan saat catatan ini ditulis.
- Smoke HTTP untuk `/admin` dan halaman hasil ujian tersebut menghasilkan 200; pemeriksaan tidak memiliki sesi login, jadi tidak menguji tampilan setelah otorisasi maupun interaksi browser.

**QA yang masih perlu dilakukan setelah login:**
1. Dashboard menampilkan Zeus pada daftar essay belum dinilai dengan jumlah 2.
2. Tombol `Nilai Essay Peserta Ini` membuka sesi Zeus yang tepat dan modal penilaian.
3. Sidebar terlihat di semua halaman admin, menu aktif benar, ciut/lebar, serta navigasi mobile.
4. Periksa penyimpanan nilai essay seperti biasa.

Tidak ada migrasi, perubahan schema, atau update data Supabase. Smoke-check Production lanjutan yang sebelumnya diparkir tetap ditunda sampai QA ini selesai.


### Verifikasi akhir deployment perbaikan feedback — 10 November 2026

- Commit kode final `85a32628341d45cc6c014bccd7a638010013484c` berhasil dideploy.
- Deployment `dpl_CqMPTJmB3z6McgobvthZrWhp166D` berstatus **READY** dan alias Production mencakup `https://grisan.vercel.app`.
- Build log menunjukkan kompilasi berhasil dan `next build` selesai; tidak ada error build.
- Pemeriksaan HTTP pada `/admin` dan `/admin/exam/a192ca93-7de5-406f-85cd-82e654149c70/results` menghasilkan **200 OK**. Halaman mengembalikan layar pemeriksaan otorisasi karena pemeriksaan HTTP tidak membawa sesi login; ini bukan QA interaksi setelah login.
- Perlu QA pengguna setelah login untuk memastikan Zeus muncul dengan 2 essay belum dinilai, tombol membuka sesi yang benar, dan sidebar tampil pada semua halaman admin.


## Identitas pemain, gelar kehormatan, dan peringkat global/kelas — 11 November 2026

**Implementasi langsung di Main**
- File aplikasi yang diubah: `app/practice/page.tsx`.
- Commit: `6b30430fd62704fe7596391aabf50d251f578938` — `feat(practice): add player identity and dual rankings`.
- Identitas pemain menampilkan sapaan motivasi, nama, kelas, gelar kehormatan, XP, level, progres XP, peringkat global, dan peringkat kelas.
- Gelar utama mengikuti peringkat global: peringkat 1–5 memiliki gelar unik; rentang 6–8, 9–15, 16–24, 25–40, 41–60, dan 61+ memakai gelar bertingkat yang positif.
- Peringkat global dan kelas dihitung untuk seluruh populasi yang dapat dibaca oleh kebijakan akses Supabase, bukan hanya dari 15 nama yang ditampilkan. Pengurutan seri dibuat konsisten dengan XP menurun lalu ID menaik.
- Panel Papan Juara tetap memiliki filter Global/Kelas dan sekarang menjelaskan lingkup daftar yang sedang ditampilkan, sambil tetap memperlihatkan posisi global dan kelas pemain.
- Koleksi badge ditampilkan dari nilai `profiles.badges` yang sudah ada apabila berbentuk array string atau array objek. Tidak ada badge baru yang dikarang, tidak ada aturan pemberian badge yang diubah, dan tidak ada perubahan database.
- Variasi warna kartu aktivitas yang telah ada dipertahankan; mesin permainan, filter, pengurutan, XP/level, penilaian, dan halaman lain tidak diubah.
- Batas verifikasi badge: format JSONB dan mekanisme pemberian badge belum terkonfirmasi di kode yang dapat ditemukan. Jika bentuk data aktual bukan array string/objek, tampilan koleksi mungkin belum menampilkan isinya; pemeriksaan format dan penyempurnaan lanjutan harus dilakukan tanpa mengubah aturan perolehan badge kecuali disetujui.
- Tidak ada SQL, migration, perubahan schema/RLS, atau perubahan data Supabase.

**Deployment**
- Vercel Production deployment: `dpl_Hi9RaCqb7f1XDHDgprTWntEmAFdD`.
- Commit: `6b30430fd62704fe7596391aabf50d251f578938`.
- Status saat diperiksa: **READY**.
- Deployment URL: `https://grisan-d00453ukt-heins14.vercel.app`; alias Production yang diharapkan tetap `https://grisan.vercel.app`.
- Build/deployment READY memastikan build berhasil, tetapi bukan bukti QA data/ranking setelah login. Smoke test visual setelah login masih perlu dilakukan untuk memeriksa peringkat diri, filter Global/Kelas, seri XP, badge, dan tampilan mobile/desktop.


### Penyempurnaan hero dan identitas leaderboard — 11 November 2026
- Commit aplikasi: `3ffbe9055532be8578ce9145bca4057b103eaf1b`.
- Menghapus dua kartu peringkat Global/Kelas dari panel kanan hero agar komposisi panel identitas lebih ringkas dan seimbang.
- Memindahkan Koleksi Badge dari panel kanan ke kolom kiri hero, tepat di bawah sapaan dan sebelum chip “Asah Otak / Kumpulkan XP / Pahami Materi”.
- Mengganti label khusus admin di leaderboard dari “Akses Admin” menjadi “Grisan Arena”.
- Tidak mengubah perhitungan peringkat, data badge, XP/level, filter leaderboard, database, atau mesin latihan.
- Menunggu pemeriksaan deployment Production dan smoke test tampilan.


## Rilis Penilaian Manual — 12 November 2026

- Perubahan terpilih dari branch `homepage-arcade-catalog` dipindahkan secara selektif ke `main`; tidak melakukan merge seluruh branch atau PR.
- Halaman `app/admin/exam/[id]/results/page.tsx` kini memuat filter kelas default berdasarkan penugasan aktif `teacher_signatories.user_id`, filter kelas dan pengurutan di area penilaian manual, serta render jawaban siswa dengan `RichTextEditor` mode baca saja.
- File migration `supabase/migrations/20261112000100_teacher_signatories_user_link.sql` ikut dicatat di `main` untuk riwayat repository. **Migration tidak dijalankan ulang** karena sudah diterapkan pada database bersama sesuai persetujuan sebelumnya.
- Rumus skor, format jawaban tersimpan, dan proses simpan nilai tidak diubah.
- Commit implementasi halaman: `8f3ffbdf6c07b65a811fadd88e479179995d7887`.
- Commit pencatatan migration: `7987a62f5b2aeef05e07827edc4379e7056c525a`.
- Deployment Production dan smoke test runtime: menunggu verifikasi.


## Rekap Nilai Terpadu — 12 November 2026

- Menambahkan halaman admin `/admin/rekap-nilai` dan menu sidebar **Rekap Nilai**.
- Halaman menyediakan dua sudut pandang: rekap per peserta (ringkasan paket/subtes, nilai terbaik, jumlah riwayat, rata-rata nilai terbaik) dan rekap per subtes (nilai terbaik/terbaru per peserta).
- Filter mencakup kelas, subtes, ujian/latihan, rentang nilai berbasis KKM sekolah, serta pencarian nama/username/judul paket. Pengurutan tersedia berdasarkan nama, kelas, nilai, dan tanggal.
- Ekspor Excel memuat ringkasan dan detail riwayat.
- Riwayat ujian dan latihan dapat dipilih dari detail masing-masing peserta, lalu dihapus secara massal setelah konfirmasi. Penghapusan memakai endpoint server dan FK `ON DELETE CASCADE` yang sudah ada untuk membersihkan detail jawaban terkait.
- Endpoint `app/api/admin/rekap-nilai/route.ts` memverifikasi sesi login. Penugasan aktif pada `teacher_signatories.user_id` hanya digunakan untuk menentukan filter kelas awal, mengikuti perilaku halaman penilaian manual. Semua akun yang berhak membuka area admin tetap dapat melihat semua kelas dan memilih kelas lain/semua kelas; penghapusan riwayat juga tidak dibatasi berdasarkan kelas.
- KKM dibaca dari `school_document_settings`; tidak ada perubahan schema, migration, RLS, atau data Supabase.
- Catatan QA: build Vercel dan uji browser setelah login masih harus diverifikasi. Pastikan akun guru mempunyai penugasan aktif dengan `user_id` yang benar, dan akun admin global tercantum di `ADMIN_USER_IDS`.


### Penyesuaian filter kelas — 12 November 2026

- Filter awal Rekap Nilai disamakan dengan halaman penilaian manual: satu kelas ampuan otomatis dipilih; lebih dari satu kelas otomatis memilih gabungan kelas ampuan.
- Penugasan hanya menjadi preferensi filter awal, bukan pembatasan data. Daftar pilihan tetap menampilkan semua kelas dan opsi **Semua kelas**.
- Pilihan filter pengguna tidak ditimpa ketika halaman dimuat ulang.
- API mengembalikan seluruh kelas dan tidak membatasi penghapusan riwayat berdasarkan kelas.


### Perbaikan otorisasi Rekap Nilai — 12 November 2026

- Menambahkan helper server lib/supabase/rekap-nilai-access.ts untuk memverifikasi sesi, admin tepercaya melalui ADMIN_USER_IDS, atau guru kelas dengan penugasan aktif pada teacher_signatories.user_id (position = 'class_teacher', is_active = true).
- Endpoint GET Rekap Nilai hanya mengizinkan dua kategori tersebut. Setelah lolos otorisasi, API tetap mengambil seluruh kelas dan seluruh riwayat; penugasan guru tidak dipakai sebagai filter server.
- Menambahkan endpoint pemeriksaan akses ringan app/api/admin/rekap-nilai/access/route.ts.
- app/admin/layout.tsx mengizinkan guru kelas aktif membuka /admin/rekap-nilai saja. Halaman admin lainnya tetap memakai pemeriksaan role yang sebelumnya berlaku.
- Penghapusan riwayat tetap tidak dibatasi berdasarkan kelas. Otorisasi DELETE memakai pemeriksaan admin/guru kelas aktif yang sama.
- File berubah: lib/supabase/rekap-nilai-access.ts, app/api/admin/rekap-nilai/route.ts, app/api/admin/rekap-nilai/access/route.ts, app/admin/layout.tsx.
- Commit berurutan: 4457c440ebada6adf056812cec8855623061ef02, 6895ddbf5792cb1c688b96f8d41b5b869eefd9a5, c25bf0fb767539f6683563a2bc7e56270f80b864, d664f847dab31a2784026fd688af555337795f40.
- Belum menjalankan build atau QA browser. Akses guru bergantung pada teacher_signatories.user_id yang benar-benar terhubung ke akun login dan penugasan masih aktif. Akses admin bergantung pada ID akun tercantum di ADMIN_USER_IDS.

- Koreksi build-safety: pemeriksaan pathname pada layout admin dibungkus Suspense, agar penggunaan usePathname tidak memicu kegagalan prerender pada build Next.js. Commit: 14a17b1fd38939d90a3914a9bce7105f5b4fff07.


## Rekap Nilai per paket dan pintasan Dashboard — 12 November 2026

- Koreksi perhitungan ringkasan paket: rata-rata, nilai tertinggi/terendah, dan ketuntasan dihitung dari nilai terbaik setiap peserta pada paket tersebut, sehingga peserta yang mengulang latihan tidak mendapat bobot ganda pada rata-rata paket.

- Menambahkan mode Per Paket pada halaman Rekap Nilai untuk merangkum tiap paket Ujian dan Latihan secara terpisah.
- Ringkasan paket menampilkan jumlah peserta, jumlah riwayat, rata-rata nilai, nilai tertinggi, jumlah/persentase peserta tuntas KKM, serta detail riwayat peserta.
- Menambahkan filter judul paket soal yang bekerja bersama filter jenis kegiatan, kelas, subtes, nilai, dan pencarian.
- Ekspor Excel mengikuti mode aktif dan menyediakan lembar ringkasan Per Paket saat mode tersebut dipilih; lembar detail riwayat tetap tersedia.
- Menambahkan pintasan Rekap Nilai di area pintasan cepat Dashboard Admin dan mempertahankan menu sidebar yang sudah ada.
- Data paket tetap memakai relasi exam_id yang sudah tersedia pada exam_sessions dan practice_attempts; tidak ada perubahan schema, migration, RLS, atau data Supabase.
- Hak akses admin/guru kelas aktif dan aturan bahwa penugasan hanya mengatur filter awal tetap dipertahankan.
- Build dan QA browser setelah perubahan ini perlu diverifikasi sebelum dinyatakan siap Production.


## Pekerjaan Bank Soal — pencarian dan penjadwalan (12 November 2026)

**Status:** implementasi awal masuk ke `main`; deployment Production berstatus READY. QA browser setelah login belum dilakukan, sehingga fitur belum dinyatakan lulus QA runtime.

- Commit implementasi awal: `f107f31732ebb332d9f6ea3a956f2e2c36bcae07` — menambahkan pencarian paket, filter Published/Hidden, checkbox Gunakan Penjadwalan, validasi jadwal wajib lengkap dan tutup setelah buka, konversi waktu WIB (Asia/Jakarta), serta ringkasan jadwal pada kartu.
- Build commit awal gagal karena satu kontainer grid jadwal belum ditutup. Kesalahan ditemukan dari log Vercel, lalu diperbaiki pada commit `f70b36ae42d9ea0ff303046c172cc444a934ef1d`.
- Deployment Production final: `dpl_RekCYFYgTCs3QJ1RhWo826c1CHui`, status **READY**, alias terverifikasi `https://grisan.vercel.app/`, branch `main`, region `iad1`.
- Tidak ada perubahan database, schema, migration, RLS, policy, grant, function, trigger, atau data. Tidak ada perubahan pada halaman Practice, mesin game, CBT, penilaian, atau penyimpanan jawaban.
- QA runtime yang masih perlu: buka Bank Soal sebagai admin, coba pencarian dan filter; tambah/edit paket dengan jadwal aktif dan nonaktif; pastikan tanggal/jam tersimpan serta tampil sebagai WIB; cek paket legacy tanpa jadwal dan status Published/Hidden.
- Tindak lanjut sebelum memperluas fitur: verifikasi tampilan jadwal WIB pada dialog siswa, tampilkan status jadwal (belum dibuka/berlangsung/ditutup), lalu lanjutkan modal form, duplikasi paket, impor terpilih, Quick Edit, PDF, dan DOCX dalam batch terpisah yang diuji.

Catatan: deployment READY membuktikan build berhasil, bukan pengujian runtime penuh. Build awal yang gagal tidak mengubah alias Production; alias utama sekarang menunjuk deployment READY di atas.


### Status jadwal paket Bank Soal — 13 November 2026

- Commit sebelum: `1c27adb4311454c15f0ede4d74115da4427f6520`.
- Commit implementasi: `6bea2ef543cb31aaf28608f59feed8f8403d8370` — `feat(bank-soal): show and filter package schedule status`.
- File berubah: `app/admin/bank-soal/page.tsx`.
- Kartu paket kini menampilkan status terhitung: Disembunyikan, Siap dibuka (tanpa jadwal), Jadwal perlu diperbaiki, Belum dibuka, Sedang berlangsung, atau Sudah ditutup.
- Filter jadwal ditambahkan tanpa mengganti filter publikasi, subtes, pencarian, atau pengurutan yang sudah ada. Paket `PRACTICE_ONLY` tetap tidak ditampilkan pada Bank Soal.
- Perhitungan status menggunakan timestamp jadwal; format waktu yang terlihat tetap WIB. Tidak ada perubahan schema, data, RLS, API, halaman Practice, CBT, scoring, atau penyimpanan jawaban.
- Deployment Production: `dpl_DonNPSrEPRh6Rc7cyYq1pwYwiqPm`, status **READY**, alias `https://grisan.vercel.app/`, branch `main`.
- Build Vercel selesai; log menunjukkan `Build Completed` dan deployment READY. QA interaksi setelah login belum dilakukan; karena itu status runtime belum dinyatakan lulus.
- Tindak lanjut: setelah smoke test Bank Soal, lanjutkan pemindahan form tambah/edit ke modal agar daftar paket menjadi area utama. Setelah itu rencanakan duplikasi paket dan impor soal terpilih dengan menjaga identitas soal/sesi lama.


### Duplikasi paket Bank Soal — 13 November 2026

- Commit: `5a56c15fe78242a5a5da2df657211ae111c35945` — `feat(bank-soal): add safe package duplication`.
- File aplikasi: `app/admin/bank-soal/page.tsx`.
- Tombol Duplikasi membuat baris paket baru dengan ID baru, judul bersufiks Salinan, pemilik berdasarkan akun admin yang sedang login, dan status Hidden.
- Pengaturan paket yang relevan dipertahankan: subtes, deskripsi, durasi, mode target, tipe aktivitas, pengacakan soal/opsi, dan visibilitas nilai/pembahasan.
- Token dan jadwal salinan dikosongkan agar tidak langsung aktif atau memakai token lama.
- Semua soal disalin dengan ID baru dan mempertahankan teks, gambar, opsi, kunci, pembahasan, tingkat kesulitan, tipe soal, skor maksimum, indikator, level kognitif, serta konfigurasi maze/flashcard yang ada pada schema.
- Pembacaan soal menggunakan pagination 500 baris. Jika penyisipan soal gagal, aplikasi mencoba membersihkan soal dan paket salinan yang baru dibuat.
- Sesi ujian, jawaban, nilai, percobaan latihan, dan riwayat siswa tidak disalin. Tidak ada perubahan schema, RLS, policy, grant, function, trigger, atau data lama.
- Deployment Production: `dpl_2tg89TaMDUXs4R6TaY9HJ6sPFAKF`, status **READY**, alias terverifikasi `https://grisan.vercel.app/`, branch `main`.
- Build Next.js dan TypeScript berhasil. Pengujian aksi duplikasi langsung setelah login belum dilakukan; khususnya perlu uji paket dengan 0 soal, paket dengan banyak soal, serta verifikasi bahwa histori sumber tidak berubah.
- Tindak lanjut: ganti Auto Import PG acak pada pengelola soal dengan pemilih paket sumber, pratinjau soal, seleksi manual, dan deteksi duplikasi berdasarkan isi pertanyaan.


### Duplikasi paket dan impor soal terpilih — 13 November 2026

- Duplikasi paket: commit `5a56c15fe78242a5a5da2df657211ae111c35945`; deployment Production `dpl_2tg89TaMDUXs4R6TaY9HJ6sPFAKF` berstatus **READY** dengan alias `https://grisan.vercel.app/`.
- Impor soal terpilih: commit `e104fdcc26a230deea694716ac72c779ca110d1c`; mengganti pemilihan acak lima soal dengan pemilihan paket sumber, pratinjau isi soal, pencarian, centang soal, dan deteksi teks pertanyaan yang sudah ada pada paket tujuan.
- Impor mempertahankan semua kolom soal yang tersedia pada schema: teks, gambar, opsi, kunci tunggal/ganda, pembahasan, tingkat kesulitan, tipe, skor maksimum, indikator, level kognitif, serta konfigurasi maze/flashcard. ID soal baru dibuat otomatis.
- Pemilihan paket sumber dibatasi ke paket Quiz dan mode yang sama (ujian dengan ujian; latihan dengan latihan). Pengelola latihan/games lainnya tidak diubah.
- Perbaikan normalisasi spasi untuk deteksi duplikasi: commit `4135ee4ef97ecda916ef3f26389a9c3311df629d`.
- Deployment Production untuk source terbaru: `dpl_69CydgJLknJzwPyu4nJhQXhWaX8F`, sedang dibangun ketika catatan ini ditulis. Status READY dan alias harus diperiksa sebelum menyatakan rilis selesai.
- Tidak ada perubahan schema, migration, RLS, policy, grant, function, trigger, atau data lama. Impor hanya menambahkan record soal baru dan tidak menghapus soal lama.
- QA runtime setelah login belum dilakukan. Uji paket sumber kosong, pilihan satu/banyak soal, soal dengan gambar/rumus/opsi, deteksi duplikat, dan pemisahan mode ujian/latihan.


### Quick Edit dan ekspor naskah soal — 13 November 2026

- Quick Edit: commit fitur `643568b98358ae3a6467de29d33014413769b4d5`; perbaikan validasi gambar `0288afddf3bfa52fe279a02b898d37ad5e0b279d`; perlindungan histori ujian dan latihan `960c85d8ee6b90be2c5864517946b2271ba7a228`.
- Quick Edit menyediakan pengubahan teks soal, pilihan/pernyataan, kunci PG tunggal/ganda dan matriks Benar/Salah, pembahasan, skor maksimum, indikator, serta level kognitif. Kolom khusus lain tidak ditimpa.
- Sebelum penyimpanan, sistem menghitung histori pada `answers` dan/atau `practice_attempt_answers` sesuai `target_mode`. Guru mendapat peringatan bila ada jawaban historis; jawaban/nilai lama tidak dihapus atau dihitung ulang otomatis.
- Ekspor PDF/naskah cetak: commit `5be232fd7f5e448f780bf228671f2c418d28e6ac`; pembatasan hanya untuk paket ujian dan render gambar pilihan: commit `816e9d7de1ea686e3c28291a4e856262eeb02ffb`.
- Pratinjau naskah menyediakan nama/alamat sekolah, judul, petunjuk, orientasi A4 potret/lanskap, identitas peserta, pilihan kunci jawaban dan pembahasan untuk naskah guru. Cetak melalui dialog browser dan pilih Simpan sebagai PDF. Konten soal dirender memakai `MathRenderer`, termasuk gambar utama dan gambar pilihan yang tersedia.
- Deployment Production terbaru: `dpl_5JGebRkDrXwfC93oDLLDVWq3tG24`, status **READY**, alias `https://grisan.vercel.app/`, branch `main`. Build Next.js dan TypeScript berhasil.
- QA browser setelah login dan uji hasil cetak pada beberapa browser/perangkat belum dilakukan; perlu cek pemenggalan halaman, rumus KaTeX, gambar, tabel, Arab/RTL, dan soal esai/matriks.
- DOCX masih tahap berikutnya. Belum dipasang dependency atau dibuat file palsu ber-ekstensi DOCX. Jalur implementasi harus menghasilkan Office Open XML yang valid, menjaga kompatibilitas package-lock, dan menguji gambar/tabel/rumus sebelum dirilis.
- Tidak ada perubahan schema, data, RLS, policy, grant, function, trigger, atau sistem Practice selain perlindungan histori yang sesuai tabel latihan.

### Catatan keamanan yang belum ditangani

- Audit Supabase masih menunjukkan RLS nonaktif pada `announcements` dan `study_materials`. Sesuai arahan, tidak ada perubahan keamanan yang dilakukan. Temuan ini tetap perlu dijadwalkan sebagai pekerjaan terpisah dengan perancangan policy yang benar.


### Ekspor naskah soal DOCX — 13 November 2026

- Fitur ekspor Word ditambahkan pada pengelola soal melalui tombol **Unduh DOCX (Word)** di panel pratinjau naskah.
- Commit implementasi: `f67c6158b4335cde47cc2207fb0e06b5ae7c3fa7`; perbaikan format run Word dan penanganan unduhan: `9122a8d9d12707641c18d3dc18ad0899a78364f4`.
- DOCX dibangun sebagai paket Office Open XML valid tanpa menambah dependency atau mengubah `package-lock.json`. Dokumen memuat identitas sekolah, judul, subtes, durasi, kolom identitas siswa, petunjuk, pertanyaan, pilihan, ruang jawaban esai, serta kunci/pembahasan jika dipilih.
- Tabel soal dan matriks Benar/Salah dirender sebagai tabel Word. Gambar soal/pilihan disematkan jika browser dapat mengambil gambar melalui CORS; jika tidak, dokumen memberi penanda teks bahwa gambar tidak dapat disematkan.
- Format teks dasar (tebal, miring, garis bawah), orientasi A4 potret/lanskap, dan karakter Arab dengan penanda RTL disertakan. Rumus LaTeX umum dikonversi ke teks matematika linear yang dapat diedit; belum menjadi objek persamaan Office Math (OMML). Font Arab mengikuti font yang tersedia di perangkat pembuka.
- Tidak ada perubahan database, schema, RLS, policy, grant, function, trigger, maupun data.
- Deployment Production terbaru: `dpl_B8WfCsPSxfw5GE1YMhy41ix79jUW`, status **READY**, commit `9122a8d9d12707641c18d3dc18ad0899a78364f4`, alias `https://grisan.vercel.app/`. Build Next.js dan TypeScript berhasil.
- Belum dilakukan uji unduhan aktual melalui browser/login dan pembukaan berkas pada Microsoft Word/LibreOffice. QA lanjutan: buka DOCX dengan soal teks, tabel, gambar yang mengizinkan CORS, gambar lintas domain yang memblokir CORS, rumus, Arab/RTL, serta soal matriks/uraian. Pastikan Word tidak meminta perbaikan dokumen dan gambar tampil dengan rasio yang sesuai.


### Penyelarasan DOCX dengan pratinjau cetak — 13 November 2026

- Commit perbaikan awal: `8e1683a8af9ac4610b4581c4a306d08784379cbf`.
- Ekspor DOCX tetap memakai objek state `paperSettings` yang sama dengan pratinjau Cetak/PDF. Nama sekolah, alamat, judul, petunjuk, orientasi, pilihan sertakan kunci jawaban, dan pilihan sertakan pembahasan tidak dibuat ulang khusus DOCX; perubahan centang tetap mengikuti aturan lama (pembahasan hanya aktif jika kunci jawaban dicentang).
- Tata letak DOCX diselaraskan lebih dekat dengan pratinjau: Georgia sebagai padanan font serif pratinjau, garis pemisah header, identitas peserta dalam susunan dua kolom, kotak petunjuk, margin A4 15 mm, dan footer. Implementasi pratinjau HTML/CSS dan alur Cetak/PDF tidak diubah.
- Belum mengklaim hasil DOCX identik. Perlu uji unduh dan pembukaan berkas pada Word/LibreOffice, termasuk orientasi, halaman, gambar, rumus, tabel, dan RTL. Tidak ada perubahan schema/database/security atau dependency.


### Penyempurnaan Bank Soal dan Kelola Soal Ujian — 13 November 2026

- Pekerjaan diarahkan ke halaman ujian yang benar: `/admin/bank-soal` dan `/admin/exam/[id]`. Halaman latihan `/admin/exams/[id]/questions` tidak diubah.
- Halaman Kelola Soal Ujian: tab awal diubah menjadi **Daftar Soal Aktif**; tab Tambah Soal Manual tetap tersedia.
- Setiap kartu soal ujian mendapat tindakan **Quick Edit** dan **Duplikasi** di samping Edit dan Hapus. Quick Edit memakai RichTextEditor untuk pertanyaan, pilihan/pernyataan, dan pembahasan; kunci, skor, indikator, serta level kognitif ikut dapat diperbarui.
- Quick Edit memeriksa histori jawaban ujian/latihan dan meminta konfirmasi sebelum perubahan yang dapat memengaruhi penilaian. Histori dan nilai lama tidak dihapus atau dihitung ulang otomatis.
- Duplikasi soal membuat record baru dengan ID baru dan menyalin kolom konten/metadata soal yang didukung, tanpa menyalin jawaban siswa.
- Import dari Paket Lain menyediakan pemilihan paket sumber, pratinjau, pencarian, pemilihan soal, dan melewati teks pertanyaan yang terdeteksi duplikat. Paket sumber disaring agar sistem ujian tidak bercampur dengan paket latihan.
- Ekspor DOCX ditambahkan ke pengaturan/pratinjau cetak yang sudah ada. Pengaturan kunci jawaban dan pembahasan mengikuti kontrol cetak yang sama. Preview PDF dan alur cetak lama dipertahankan.
- Halaman Bank Soal: filter pencarian/status/jadwal/subtes/pengurutan dibuat dapat membungkus baris agar tidak menyempit dan memicu overflow horizontal.
- Commit aplikasi: `0ffc464f0095e3d9fcb87bf64b6799b687bb1425`; koreksi refresh handler `651cb6ad43dcae97961cf09dfa04965c48d1a803`; koreksi preview ganda `951db9696719fe2cc96c2caebe99362fe3ce6b06`; layout Bank Soal `2644a630e1a323672cb0997facd399376431f244`.
- Catatan: deployment awal gagal karena blok pratinjau DOCX ganda dengan styled-jsx. Blok duplikat telah dihapus pada commit `951db969`; deployment commit tersebut perlu dipastikan READY sebelum rilis dinyatakan berhasil.
- Belum dilakukan QA browser setelah login. Perlu menguji Quick Edit, duplikasi, impor paket, pembatasan histori, unduhan DOCX dan pembukaan di Word, serta tampilan Bank Soal desktop/mobile.


### Quick Edit inline tanpa toolbar — 13 November 2026

- Quick Edit pada `/admin/exam/[id]` dipindahkan dari dialog mengambang ke area langsung di dalam kartu soal yang dipilih.
- Editor memakai RichTextEditor/Tiptap yang sama, tetapi toolbar disembunyikan khusus pada mode Quick Edit. Konten rich text yang sudah ada tetap dapat diedit; mode ini tidak menolak soal berisi rumus, tabel, atau gambar.
- Perubahan pertanyaan, opsi/pernyataan, pembahasan, kunci jawaban, bobot, indikator, dan level kognitif tetap disimpan sebagai satu kesatuan dengan tombol Simpan/Batal.
- `RichTextEditor` mendapat prop opsional `showToolbar` dengan default `true`, sehingga editor lengkap yang sudah ada tidak berubah.
- Commit: `56ba5619ac6155cfe7bed739a8e394af8edd7734` dan `2ed11b24e5c0b589c1818a8658c5c9e66899ae25`.
- Build Vercel dan QA interaksi setelah login masih perlu diverifikasi. Tidak ada perubahan schema/database, histori jawaban, scoring, atau halaman latihan.


### Generator materi ajar AI — 23 November 2026

- Implementasi dilakukan langsung pada branch `main`, sesuai arahan; tidak menggunakan Preview dan tidak membuat branch baru.
- Migrasi Supabase Production `extend_study_materials_for_ai_content` menambahkan `content_html`, `status`, `curriculum_track`, `grade`, `topic_id`, dan `updated_at`; `file_url` menjadi nullable. Verifikasi setelah migrasi menunjukkan 14 record lama tetap ada, semuanya berstatus `published`, dan 14 tautan file lama tetap terisi.
- API admin `/api/admin/ai/generate-materials` ditambahkan. Endpoint memakai pemeriksaan same-origin dan `requireTrustedAdmin()`, katalog kurikulum yang sudah ada, serta provider AI Groq/Gemini. Output terstruktur divalidasi sebelum dikonversi menjadi HTML untuk editor.
- Halaman `/admin/materi-ai` ditambahkan dengan pilihan jalur TKA SD atau pembelajaran kelas 6, mata pelajaran, topik, arahan tambahan, generator, dan penyuntingan menggunakan `RichTextEditor`.
- Penyimpanan mendukung status `draft` atau `published`; materi baru default disimpan sesuai tindakan guru. Publikasi memerlukan tindakan eksplisit guru.
- Sidebar admin mendapat menu **Pembuat Materi AI**.
- Katalog siswa `/materi` hanya meminta record berstatus `published`; materi digital dengan `content_html` memiliki halaman baca `/materi/[id]`. Materi lama yang menggunakan tautan file tetap didukung.
- Penyesuaian daftar Konten Website agar record materi digital internal tidak memicu pratinjau URL kosong.
- Commit langsung ke `main`: API `16114f02`; halaman generator `00f0c50f`; menu admin `2eb54a4c`; katalog siswa `6295e969`; halaman baca `6ac2ef9e`; perbaikan penulis saat edit `5c1d15f7`; kompatibilitas CMS lama `696ba863`.
- Deployment Production untuk commit terakhir `696ba8636a556612890f274429ada3b2f8875c18` telah dibuat oleh Vercel dan saat catatan ini diperbarui masih berstatus QUEUED. Belum boleh dinyatakan READY sebelum pemeriksaan deployment selesai.
- Build/type-check dan QA browser login belum dikonfirmasi. Perlu menguji akses non-admin ditolak oleh API, generasi untuk TKA dan kelas 6, penyuntingan rumus/gambar/tabel, simpan draf, terbitkan, dan pembatasan katalog siswa.
- Catatan keamanan penting: `study_materials` dan `announcements` masih RLS nonaktif dengan policy lama yang mengizinkan operasi publik ketika RLS diaktifkan. UI admin saja tidak melindungi akses langsung ke REST API Supabase. API AI yang baru memakai trusted-admin server-side, tetapi perbaikan RLS dan pemindahan operasi CMS lama ke server perlu menjadi pekerjaan keamanan tersendiri. Jangan mengklaim tabel sudah aman hanya karena halaman generator berada di area admin.

- Build pertama untuk halaman baca materi gagal pada tahap prerender karena `useParams()` berada di Client Component tanpa Suspense. Temuan dari log Vercel diperbaiki pada commit `95da9604890fed3e6cb472311f62ecb40c0c4937` dengan membungkus komponen pembaca dalam `Suspense`. Deployment Production untuk commit perbaikan ini sedang BUILDING saat pemeriksaan terakhir; status READY belum terkonfirmasi.

## 10. Audit AI dan rencana lanjutan — 23 November 2026

### Arsip perkembangan AI yang sudah diverifikasi

Catatan ini melengkapi arsip generator materi pada bagian sebelumnya. Tidak membuat roadmap/checklist terpisah.

**Provider AI teks**
- Implementasi pusat provider berada di lib/ai/provider.ts; alur dipakai oleh generator soal, perencanaan ilustrasi soal, analisis visual soal batch, dan generator materi ajar.
- Konfigurasi aktual platform_service_settings.ai_config dibaca secara read-only pada 23 Nov 2026: urutan Groq → Gemini akun kedua → Gemini akun utama; ketiganya aktif. Pembaruan konfigurasi tercatat 21 Nov 2026. Tidak ada nilai API key yang dibaca atau dicatat.
- Audit ai_usage_logs untuk 7 hari terakhir menemukan 42 percobaan sukses yang tercatat: 28 pembuatan soal otomatis, 10 analisis visual soal batch, dan 4 generator materi. Semua tercatat berhasil melalui Groq openai/gpt-oss-120b; rata-rata latensi masing-masing sekitar 2,1 detik, 2,6 detik, dan 4,8 detik. Tidak ada fallback Gemini yang tercatat pada hasil query periode tersebut. Ini membuktikan penggunaan Groq pada sampel log, bukan jaminan semua permintaan selalu berhasil.
- Provider mencatat percobaan sukses/gagal/skip ke ai_usage_logs, membaca urutan provider dari pengaturan layanan, dan melakukan fallback berurutan. Groq mencoba ulang hanya pada kegagalan validasi JSON Schema, bukan pada HTTP 429.

**Pembuatan gambar dan penyimpanan**
- Gambar soal non-matematika memakai Cloudflare Workers AI model @cf/black-forest-labs/flux-1-schnell; ini jalur terpisah dari fallback teks Groq/Gemini.
- Soal matematika yang memerlukan visual presisi diarahkan ke renderer matematika deterministik dan validasi, bukan generator gambar bebas, untuk mengurangi risiko diagram yang salah.
- Hasil gambar diunggah melalui /api/media/upload. Urutan penyimpanan aktual di pengaturan database: ImageKit → Google Drive → Supabase Storage; ketiganya aktif pada konfigurasi 21 Nov 2026.
- Route FLUX belum mencatat penggunaan ke ai_usage_logs; statistik provider AI pada Pusat Layanan karena itu tidak mewakili seluruh biaya/pemakaian gambar. Kredensial dan keberhasilan runtime FLUX belum diverifikasi dalam audit ini.

**Generator materi ajar**
- API /api/admin/ai/generate-materials memakai fallback teks yang sama, validasi JSON, dan mengubah hasil menjadi HTML untuk RichTextEditor.
- Katalog kelas 6 sudah memuat bab Bahasa Indonesia, IPAS, Bahasa Inggris, dan Bahasa Jawa Grengseng. Materi Bahasa Jawa yang diminta pengguna memiliki struktur tujuh bagian: Pitakon Panggugah, Materi, Njembarake Kawruh, Pitutur Luhur, Dudutan, Assesmen Sumatif, dan Refleksi.
- Commit 583475a243801ad4cf6e5371acfc95224bfcdb5b menambahkan pemilihan satu/beberapa/semua topik. Tiap topik diproses berurutan dan disimpan sebagai draf terpisah. Deployment dpl_9bQATFLMLis3GftqBqzu68swSqt3 berstatus READY pada Production/main.
- Commit 50fa79189c77ace86b3566a230761c912f896d8f dan 1dcb733747067d59f24b48b0e6c46c5c4f8a32a1 memperbaiki konversi karakter literal \n dan baris baru menjadi pergantian baris HTML.
- Pembuatan AI selalu mengirim status draft; tombol Terbitkan masih tersedia sebagai tindakan manual eksplisit guru. Daftar draf yang baru dibuat saat ini disimpan di state halaman, sehingga daftar tersebut belum tentu tetap terlihat setelah halaman dimuat ulang, meskipun record sudah tersimpan di database.

### Temuan yang masih terbuka

1. **Uji batch materi:** belum ada konfirmasi uji browser untuk satu bab, beberapa bab, pilih semua, kegagalan di tengah batch, dan memastikan seluruh hasil tersimpan sebagai draf.
2. **Pemulihan daftar draf:** daftar hasil batch masih state sementara di browser; perlu memuat kembali draf tersimpan dari database agar tidak hilang dari tampilan setelah refresh.
3. **Akurasi kurikulum:** prompt generator saat ini mengirim judul, deskripsi, dan indikator topik. Catatan sumber buku/struktur khusus mata pelajaran belum seluruhnya dipaksakan ke prompt dan skema JSON. Khusus Bahasa Jawa, skema umum 3–8 bagian belum menjamin tujuh bagian Grengseng tampil lengkap.
4. **Pecahan di editor materi:** konversi pecahan teks biasa telah dicoba pada RichTextEditor, tetapi pengguna sebelumnya melaporkan pecahan masih tampil sebagai teks biasa. Statusnya belum lulus QA visual dan harus ditelusuri sebelum dinyatakan selesai.
5. **Gambar FLUX:** perlu uji gambar nyata, pemeriksaan ketepatan brief, penanganan kuota/timeout, dan pencatatan penggunaan agar biaya serta kegagalan dapat dipantau.
6. **Analisis dan koreksi esai:** analisis visual soal sudah memakai fallback multi-provider. Integrasi multi-provider untuk analisis hasil ujian yang lebih luas dan koreksi esai otomatis masih merupakan pengembangan lanjutan; penilaian esai manual yang ada tidak boleh terganggu.

### Urutan kerja satu minggu yang disarankan

- **Tahap 1 — Verifikasi generator materi:** uji satu topik dan beberapa topik, status draf, penyimpanan, refresh, serta pemformatan dialog literal \n.
- **Tahap 2 — Mutu isi:** kirim sumber kurikulum yang relevan ke prompt dan buat struktur khusus Bahasa Jawa tujuh bagian; cek kebenaran latihan dan pembahasan.
- **Tahap 3 — Editor:** telusuri jalur pecahan dari respons AI → HTML → prepareEditorContent → node Mathematics → tampilan editor dan halaman baca.
- **Tahap 4 — Gambar:** uji FLUX dan jalur renderer matematika, lalu tambahkan pencatatan penggunaan gambar tanpa mencampur statistiknya dengan token teks.
- **Tahap 5 — AI penilaian:** audit alur analisis hasil dan koreksi esai yang sudah ada sebelum memutuskan integrasi provider; jangan mengubah perhitungan nilai atau penilaian manual tanpa uji terpisah.

**Batas audit:** pemeriksaan ini membaca riwayat GitHub, kode main, konfigurasi urutan provider dan agregat log Supabase. Belum melakukan uji browser/login, belum memanggil model AI untuk menghasilkan materi/gambar baru, dan belum mengubah konfigurasi provider maupun database.


### Pemulihan draf dan referensi sumber pada generator — 23 November 2026

- Perbaikan lanjutan dilakukan langsung pada `main`; tidak menggunakan Preview.
- Halaman Pembuat Materi AI sekarang meminta daftar draf melalui API saat jalur kurikulum atau mapel berubah. Draf dimuat dari `study_materials` berdasarkan akun pembuat, status draft, jalur, dan mapel; dibatasi 100 draf terbaru.
- API `/api/admin/ai/generate-materials` mendapat aksi `list` yang tetap melewati `requireTrustedAdmin()`. Tidak ada akses baca langsung dari browser ke tabel Supabase.
- Setelah guru menyimpan draf, kartu daftar diperbarui; setelah guru menerbitkan materi, kartu draf tersebut dihapus dari daftar draf.
- Prompt generator sekarang menerima `sourceNote` dan metadata dasar kurikulum dari katalog mapel. Prompt juga melarang AI mengarang judul bab, ISBN, kutipan, atau isi buku yang tidak tercantum pada sumber.
- Untuk Bahasa Jawa Grengseng kelas VI, prompt mewajibkan tujuh bagian sesuai urutan: Pitakon Panggugah, Materi, Njembarake Kawruh, Pitutur Luhur, Dudutan, Assesmen Sumatif, dan Refleksi. Validasi server menolak hasil yang tidak memiliki ketujuh judul tersebut atau urutannya berubah. Instruksi jumlah bagian pada prompt juga dibuat kondisional agar tidak bertentangan dengan tujuh bagian wajib.
- Referensi PJOK diperbarui dengan buku siswa Kelas VI pada SIBI, ISBN 978-634-00-3173-7, di samping Panduan Mata Pelajaran PJOK 2025. SIBI mencantumkan Pusat Perbukuan sebagai penerbit dan Alda Indrawan serta Tri Agus Prasetijo sebagai penulis.
- Rujukan resmi yang diperiksa: katalog SIBI (https://buku.kemendikdasmen.go.id/katalog/pendidikan-jasmani-olahraga-dan-kesehatan-untuk-sdmi-kelas-vi) dan Panduan Mata Pelajaran PJOK 2025 (https://kurikulum.kemendikdasmen.go.id/file/panduan/dokumen/Panduan%20Mata%20Pelajaran%20PJOK.pdf).
- Batas QA: kode telah diperbarui di GitHub, tetapi build Production dan uji browser login belum diverifikasi. Perlu uji muat ulang halaman, pergantian mapel, daftar draf lintas sesi, simpan, terbitkan, dan validasi tujuh bagian Bahasa Jawa.
- Audit katalog menemukan mapel yang belum tersedia pada generator kelas VI, terutama Pendidikan Agama dan Seni Budaya. Referensi SIBI menunjukkan PAI Kelas VI ISBN 978-602-244-676-7 (edisi 1) dan buku/panduan seni per bidang yang bervariasi tahun serta kelasnya. Jangan menyamakan tahun/edisi atau menyusun daftar bab sebelum buku siswa kelas VI yang sesuai bidang dipastikan.
- Rincian referensi tambahan yang ditemukan di SIBI:
  - Pendidikan Agama Islam dan Budi Pekerti Kelas VI: ISBN 978-602-244-676-7 (edisi 1); Panduan Guru ISBN 978-602-244-675-0. Data katalog yang ditemukan belum menunjukkan edisi revisi lebih baru untuk kelas VI.
  - Pendidikan Pancasila Kelas VI: buku audio/teks dengan ISBN 978-623-194-652-2 (edisi 2023). Materi tetap perlu diselaraskan dengan CP 046/H/KR/2025, bukan menganggap buku 2023 sebagai dokumen CP terbaru.
  - Matematika Kelas VI: Panduan Guru di SIBI ISBN 978-602-427-900-4; katalog panduan mapel Matematika 2025 tetap menjadi rujukan CP/ATP. Jangan mengklaim ISBN ini sebagai buku siswa.
  - Seni Budaya bukan satu buku tunggal yang seragam. SIBI memuat Panduan Guru Seni Musik Kelas VI ISBN 978-602-244-605-7 dan Panduan Guru Seni Teater Kelas VI Edisi Revisi ISBN 978-634-00-3165-2. Bukti buku siswa kelas VI untuk semua cabang Seni Rupa/Musik/Tari/Teater belum lengkap pada penelusuran ini.
  - Karena Pendidikan Agama memiliki beberapa agama/kepercayaan dan Seni Budaya dapat memilih cabang seni, penambahan katalog perlu mengikuti mata pelajaran yang benar-benar diajarkan sekolah, bukan mengaktifkan satu varian agama/seni secara otomatis.


### Penambahan katalog tiga agama yang diajarkan di sekolah — 23 November 2026

- Berdasarkan konfirmasi guru, sekolah menyelenggarakan Pendidikan Agama Islam, Kristen, dan Katolik. Pendidikan Agama Buddha, Hindu, Khonghucu, dan Kepercayaan tidak dimasukkan.
- Katalog `GRADE_6_CATALOG` sekarang memiliki tiga mapel agama terpisah, masing-masing dengan kelompok topik dan indikator sendiri; bukan satu materi agama generik.
- Pendidikan Agama Islam dipetakan pada lima elemen CP Fase C: Al-Qur’an Hadis, Akidah, Akhlak, Fikih, dan Sejarah Peradaban Islam. Sumber SIBI: buku siswa ISBN 978-602-244-676-7 dan Panduan Guru ISBN 978-602-244-675-0 (Edisi 1).
- Pendidikan Agama Kristen dipetakan pada empat elemen CP Fase C: Allah Berkarya, Manusia dan Nilai-nilai Kristiani, Gereja dan Masyarakat Majemuk, Alam dan Lingkungan Hidup. SIBI menyediakan Panduan Guru kelas VI ISBN 978-602-244-666-8 (Edisi 1); buku siswa kelas VI belum terverifikasi dalam katalog saat peninjauan. Prompt AI mengingatkan guru untuk mencocokkan dengan buku siswa yang dipakai sekolah dan tradisi gereja setempat.
- Pendidikan Agama Katolik dipetakan pada empat elemen CP Fase C: Pribadi Peserta Didik, Yesus Kristus, Gereja, dan Masyarakat. Sumber SIBI: buku siswa kelas VI ISBN 978-602-244-690-3 (Edisi 1).
- Semua mapel agama memakai CP Fase C dari Keputusan Kepala BSKAP Nomor 046/H/KR/2025; fase C berlaku untuk kelas V–VI, sehingga topik katalog bukan urutan semester atau klaim bab resmi buku.
- Rujukan SIBI yang diperiksa:
  - PAI siswa: https://buku.kemendikdasmen.go.id/katalog/pendidikan-agama-islam-dan-budi-pekerti-untuk-sdmi-kelas-vi
  - PAI guru: https://buku.kemendikdasmen.go.id/katalog/buku-panduan-guru-pendidikan-agama-islam-dan-budi-pekerti-untuk-sdmi-kelas-vi
  - Kristen guru: https://buku.kemendikdasmen.go.id/katalog/buku-panduan-guru-pendidikan-agama-kristen-dan-budi-pekerti-untuk-sd-kelas-vi
  - Katolik siswa: https://buku.kemendikdasmen.go.id/katalog/pendidikan-agama-katolik-dan-budi-pekerti-untuk-sd-kelas-vi
  - CP resmi 046/H/KR/2025: https://kurikulum.kemendikdasmen.go.id/file/1753929861_manage_file.pdf
- Catatan deployment: deployment docs-only sebelumnya dibatalkan Vercel karena Ignored Build Step mengembalikan exit code 0. Ini bukan bukti kegagalan compile; konfigurasi tersebut melewati build. Commit kode katalog ini perlu dipastikan mendapat deployment Production baru, lalu cek status build.

### Penambahan katalog Seni dan Budaya Fase C — 23 November 2026

- Menambahkan empat pilihan katalog yang berdiri sendiri pada jalur GRADE_6: Seni Rupa, Seni Musik, Seni Tari, dan Seni Teater.
- Setiap katalog dipetakan ke CP Fase C berdasarkan Keputusan Kepala BSKAP Nomor 046/H/KR/2025; topik dan indikator merupakan ringkasan kurasi, bukan kutipan verbatim CP dan bukan urutan bab buku.
- Catatan struktur kurikulum: satuan pendidikan menyediakan minimal satu jenis seni dan murid memilih satu jenis seni. Empat katalog tersedia sebagai pilihan; sekolah tidak otomatis harus mengajarkan keempatnya. Pemilihan yang dipakai sekolah harus mengikuti ATP dan kondisi satuan pendidikan.
- Referensi buku kelas VI yang berhasil diverifikasi saat peninjauan:
  - Seni Rupa: Panduan Guru Edisi Revisi 2025, Taufik Hidayatulloh dan Taibatus Solehah, ISBN 978-634-00-3151-5 (jil.6); versi PDF tercantum ISBN 978-634-00-3153-9 (jil.6 PDF).
  - Seni Musik: Buku Panduan Guru, Maylan Sofian dan Rohadi Sukton Nurjamal, ISBN 978-602-244-605-7.
  - Seni Tari: Buku Panduan Guru, Agus Budiman dan Dyan Indah Purnama Sari, ISBN 978-602-244-840-2.
  - Seni Teater: Panduan Guru Edisi Revisi, Mutiara Fallahdani dan Deden Haerudin, ISBN 978-634-00-3165-2.
- Buku-buku yang terverifikasi di atas adalah panduan guru. Buku siswa kelas VI untuk keempat cabang seni belum berhasil diverifikasi dalam penelusuran ini; jangan mengklaim ISBN panduan guru sebagai ISBN buku siswa atau mengarang urutan bab. Materi AI harus tetap memakai CP Fase C dan disesuaikan dengan buku siswa/ATP yang benar-benar digunakan sekolah.
- Sumber:
  - CP 046/H/KR/2025: https://kurikulum.kemendikdasmen.go.id/file/1753929861_manage_file.pdf
  - Permendikdasmen 13/2025 (keterangan jenis seni yang disediakan/dipilih): https://www.peraturan.go.id/files/Permendikdasmen-no-13-tahun-2025.pdf
  - Seni Rupa: https://static-sc.cloudapp.web.id/content/pdf/bukuteks/kurikulum21/Seni_Rupa_BG_KLS_VI_Rev.pdf
  - Seni Musik: https://buku.kemendikdasmen.go.id/katalog/buku-panduan-guru-seni-musik-untuk-sdmi-kelas-vi
  - Seni Tari: https://icmlibrary.or.id/katalog/10928
  - Seni Teater: https://buku.kemendikdasmen.go.id/katalog/panduan-guru-seni-teater-untuk-sdmi-kelas-vi-edisi-revisi
- Kode ditambahkan langsung ke branch main. Status build Production perlu diverifikasi sebelum dinyatakan aktif di situs.

### Penguatan mutu prompt dan validasi materi AI — 23 November 2026

- Perubahan kode dilakukan langsung pada `main` dalam commit `531086d7abd7624a87b2826a8d7cf5d92a4b8151`, file `app/api/admin/ai/generate-materials/route.ts`.
- Prompt sekarang memberi pedoman khusus per mapel untuk tiga agama yang diajarkan sekolah, empat cabang seni, PJOK, dan Bahasa Jawa. Pedoman mencegah pencampuran ajaran agama, kutipan kitab suci/ayat yang direka, mengklaim panduan guru sebagai buku siswa, serta aktivitas seni/PJOK yang tidak aman atau mensyaratkan alat khusus.
- Instruksi latihan diperketat: 3–5 latihan bervariasi, masing-masing dengan jawaban dan pembahasan yang dapat diperiksa. Model diminta memeriksa ulang hitungan, satuan, fakta, ejaan, istilah, dan konsistensi; jika rujukan tidak cukup, jangan mengarang detail dan beri catatan verifikasi kepada guru.
- Validasi struktur Bahasa Jawa sekarang menuntut tepat tujuh bagian dengan judul dan urutan yang persis. Sebelumnya validasi hanya memastikan tujuh judul wajib muncul berurutan, tetapi masih mengizinkan bagian tambahan di antaranya/di luar daftar.
- Rujukan `sourceNote` dan metadata kurikulum dari katalog tetap disisipkan ke prompt. Instruksi baru menegaskan pembedaan buku siswa, panduan guru, dan dokumen CP.
- Batas pekerjaan: ini penguatan instruksi dan validasi struktur, bukan verifikasi otomatis kebenaran faktual semua jawaban AI. Pemeriksaan isi dan QA browser sengaja ditunda untuk satu sesi pengujian gabungan sesuai arahan pengguna.
- Deployment Vercel Production untuk commit tersebut terdeteksi dengan ID `dpl_54HQPkTYbRqe6ch66qCEhSkRhrBA`, target Production, branch `main`; saat pencatatan masih BUILDING. Status READY dan QA runtime belum dikonfirmasi.

### Normalisasi pecahan materi AI pada editor dan halaman baca — 23 November 2026

- Perubahan kode dilakukan langsung pada `main`; tidak menyentuh schema, data, scoring, atau alur CBT.
- `components/editor/RichTextEditor.tsx` kini menormalisasi tiga bentuk pecahan yang umum dikirim AI sebelum konten dimuat ke Tiptap: LaTeX `\\frac{a}{b}` tanpa delimiter `$...$`, glyph pecahan Unicode (½, ⅓, ⅔, ¼, ¾, dan seterusnya), serta bentuk numerik `a/b`. Bentuk-bentuk ini diubah menjadi node Mathematics agar dapat tampil sebagai pecahan bertingkat dan tetap dapat diedit.
- Normalisasi dilakukan dalam satu lintasan teks dan melewati node matematika Tiptap yang sudah ada agar tidak membuat node pecahan bersarang atau memproses ulang rumus lama.
- `components/MathRenderer.tsx` diberi dukungan yang sama untuk halaman baca materi, termasuk pecahan campuran seperti `1 1/2`. Tujuannya menjaga hasil baca tetap konsisten ketika konten lama atau konten AI belum pernah dibuka/disimpan ulang melalui editor.
- Commit terkait: `4065a2f` (normalisasi awal editor), `ff125f3` dan `a2169da` (penyempurnaan agar konversi tidak bersarang), serta `9ae799c` (renderer halaman baca).
- Batas QA: perubahan ini belum diuji visual di browser dan belum diklaim menyelesaikan seluruh variasi rumus. Pengujian gabungan nanti perlu mencakup pecahan numerik, pecahan campuran, LaTeX berdelimiter/tanpa delimiter, glyph Unicode, operasi pecahan, rumus lama, buka-simpan-buka ulang di editor, serta tampilan halaman baca.

### Pencatatan penggunaan generator gambar AI — 23 November 2026

- Audit kode menemukan endpoint `app/api/admin/ai/generate-question-image/route.ts` menggunakan Cloudflare Workers AI `@cf/black-forest-labs/flux-1-schnell`, tetapi belum mencatat percobaan gambar ke `ai_usage_logs`.
- Ditambahkan helper `recordAIUsage` pada `lib/ai/provider.ts` untuk memakai format tabel log yang sudah digunakan provider AI teks; tidak ada migration atau perubahan schema.
- Endpoint gambar sekarang mencatat status sukses/gagal, model, provider, request ID, durasi, dan kode kegagalan untuk respons Cloudflare gagal, timeout, atau hasil lebih dari 8 MB. Log gambar tetap dibedakan melalui task `question_image_generation`; kolom token dibiarkan kosong karena model gambar tidak memberikan usage token melalui endpoint ini.
- Commit: `a1dbf9f` (helper log) dan `b5b4dc8` (integrasi endpoint).
- Audit Visual Math: mesin diagram deterministik sudah memiliki tujuh renderer, pemeriksaan intent/layout, validasi artefak, serta regression script `scripts/test-visual-math.cjs`. Dokumen arsitektur menyatakan AI hanya mengusulkan intent; nilai hitung dan diagram final harus ditentukan program deterministik. Tidak ada perubahan pada mesin tersebut dalam tahap ini.
- Batas QA: belum memanggil Cloudflare/FLUX, belum menguji unggah hasil gambar, dan belum menjalankan regression script Visual Math. Pengguna meminta pengujian dikumpulkan untuk satu sesi berikutnya. Pastikan sesi gabungan memeriksa hasil gambar, timeout/429, log `ai_usage_logs`, alur penyimpanan, serta regression Visual Math.

### Audit lanjutan AI analisis butir dan saran penilaian uraian — 23 November 2026

- Audit read-only pada `app/api/admin/ai/analyze-question/route.ts`, `app/api/admin/ai/grade-essay/route.ts`, dan integrasi UI di `app/admin/exam/[id]/analysis/page.tsx` serta `app/admin/exam/[id]/results/page.tsx`.
- Analisis kualitas butir soal sudah memakai `generateJsonWithFallback` (Groq/Gemini sesuai urutan konfigurasi), pemeriksaan admin tepercaya, dan same-origin. Output hanya berupa kesimpulan, kekuatan, hal yang perlu ditinjau, dan rekomendasi. Prompt melarang perubahan kunci otomatis; tidak ada penyimpanan perubahan soal dari endpoint ini.
- Saran penilaian essay/uraian juga sudah memakai fallback provider yang sama. Jawaban kosong diberi rekomendasi nol melalui aturan lokal tanpa dikirim ke AI. Untuk jawaban terisi, AI hanya mengembalikan rekomendasi skor dan umpan balik.
- UI menyatakan saran AI tidak langsung disimpan atau menetapkan nilai. Guru harus menekan tombol `Gunakan skor saran` secara eksplisit bila setuju; nilai tetap berada pada state penilaian guru sampai tindakan simpan manual. Penyimpanan nilai dilakukan melalui `teacher_score` dan perhitungan nilai akhir yang sudah ada.
- Tidak ada perubahan kode pada area penilaian dalam audit ini. Integrasi multi-provider untuk analisis butir dan rekomendasi essay ternyata sudah tersedia; pekerjaan yang tersisa adalah QA akurasi, prompt, batas skor, dan konsistensi UI.
- Hal yang perlu diperhatikan saat QA: route menetapkan skor minimum 1 untuk jawaban apa pun yang terisi pada essay dengan skor maksimal ≥3, termasuk jawaban yang dinilai tidak relevan (sesuai aturan prompt saat ini). Ini hanya rekomendasi AI, bukan skor yang otomatis tersimpan. Perlu dipastikan kebijakan ini memang dikehendaki guru sebelum mengubahnya.
- Tidak mengubah algoritma nilai, nilai manual, data jawaban, kunci, XP, atau CBT. Sesi uji gabungan tetap ditunda sesuai arahan pengguna.

### Status deployment gabungan perubahan AI — 23 November 2026

- Vercel Production untuk commit kode `b5b4dc8150842e4fcb7b3de000bc99818d94305c` telah diverifikasi **READY**.
- Deployment ID: `dpl_Gn6DgtfxFSCYMAekZYzkWkGeq3va`; branch `main`; target `production`; alias Production terverifikasi mencakup `https://grisan.vercel.app/`.
- Commit tersebut memuat perubahan kode sebelumnya pada rangkaian ini: penguatan prompt/validasi materi AI, normalisasi pecahan editor/renderer, serta pencatatan penggunaan generator gambar AI. Dengan demikian perubahan kode tersebut sudah masuk ke artefak Production yang READY.
- Pembaruan `ROADMAP.md` setelah commit kode memicu deployment dokumentasi yang dapat berstatus CANCELED oleh Ignored Build Step; hal tersebut tidak membatalkan deployment aplikasi READY di atas.
- QA runtime dan uji browser tetap belum dilakukan. Pengujian fitur materi AI, pecahan, gambar FLUX, dan analisis/penilaian AI akan dikumpulkan pada satu sesi gabungan sesuai arahan pengguna.




### Pemisahan statistik penggunaan AI teks dan generator gambar — 23 November 2026

- Audit menemukan bahwa endpoint `/api/admin/ai-usage` dan halaman `app/admin/pusat-layanan/page.tsx` masih menampilkan seluruh keberhasilan sebagai satu angka. Setelah FLUX mulai menulis ke `ai_usage_logs`, statistik gambar ikut masuk ke agregat umum meskipun gambar tidak memakai token teks.
- API sekarang mempertahankan field agregat lama untuk kompatibilitas, sekaligus menambahkan `textCalls`, `textFailures`, `textTokens`, `imageCalls`, dan `imageFailures`. Klasifikasi gambar menggunakan task `question_image_generation`; semua task lain dihitung sebagai AI teks.
- Halaman Pusat Layanan kini menampilkan kartu terpisah untuk keberhasilan AI teks, keberhasilan gambar, kegagalan gambar, seluruh percobaan gagal, dan total token AI teks. Tabel aktivitas terbaru tetap menampilkan log per percobaan.
- File yang diubah: `app/api/admin/ai-usage/route.ts` dan `app/admin/pusat-layanan/page.tsx`. Tidak ada perubahan schema, migration, konfigurasi provider, token, data siswa, atau alur AI yang menghasilkan konten.
- Commit API: `fca79ee9e5bf1aea862982cd2aa59540f02939da`. Commit UI: `87fa547a01b65eccbd9b25327b3e3823c3324155`.
- Verifikasi statis setelah commit memastikan field statistik baru tersedia pada respons API dan digunakan pada kartu UI. Ini bukan pengganti build atau uji browser.
- Deployment Vercel Production untuk commit UI terdeteksi dengan ID `dpl_Bsdn4cH5YPn3CFkXbS4w55LhnzNW`, branch `main`, target `production`; status terakhir saat catatan ini ditulis **QUEUED**. Status READY belum dikonfirmasi.
- QA browser tetap ditunda untuk sesi gabungan sesuai arahan pengguna. Sesi tersebut perlu memastikan angka gambar tidak menambah token teks, statistik per provider tetap konsisten, dan tabel aktivitas menampilkan log FLUX dengan benar.


### Konfirmasi akhir deployment statistik AI dan audit perbedaan branch — 23 November 2026

- Status deployment Production `dpl_Bsdn4cH5YPn3CFkXbS4w55LhnzNW` untuk commit kode `87fa547a01b65eccbd9b25327b3e3823c3324155` telah dikonfirmasi **READY** melalui status deployment Vercel yang tampil pada sesi ini.
- Deployment berada di project `grisan`, branch `main`, target `production`, URL `https://grisan-ggwl2vskn-heins14.vercel.app`. Alias branch-main `grisan-git-main-heins14.vercel.app` tersedia; domain utama Production tetap `https://grisan.vercel.app/` sesuai riwayat deployment sebelumnya.
- Catatan deployment pada entri pemisahan statistik AI di atas diperbarui dari status sementara QUEUED/BUILDING menjadi READY. Log build menunjukkan kompilasi Next.js berhasil dan masuk tahap TypeScript; status READY berasal dari konfirmasi deployment Vercel.
- Perbandingan GitHub `main` dengan `homepage-arcade-catalog` pada snapshot ini berstatus diverged (55 commit ahead, 487 behind), tetapi daftar file yang berbeda hanya `ROADMAP.md`. Tidak ditemukan perbedaan file aplikasi yang dapat dipromosikan/di-merge pada saat pemeriksaan ini. Karena itu tidak ada merge kode Preview yang dilakukan.
- Tidak ada pengujian browser/runtime dalam pemeriksaan ini. QA fitur AI, pecahan, FLUX, ekspor DOCX, Quick Edit, dan alur terkait tetap dikumpulkan untuk sesi gabungan sesuai keputusan pengguna.
- Sisa pekerjaan Production yang masih menunggu QA gabungan: pengujian DOCX di Word/LibreOffice; QA fitur Bank Soal/Quick Edit/impor; serta QA fitur AI, pecahan, FLUX, dan alur terkait. Audit dan penerapan RLS `announcements`/`study_materials` telah diselesaikan pada 23 November 2026 setelah persetujuan pengguna; lihat catatan terbaru di bawah.


### Pengamanan RLS pengumuman dan materi belajar — 23 November 2026

- Setelah persetujuan pengguna, perubahan database diterapkan langsung pada project Supabase Production `twjdguiihtettgfwpivg`; tidak membuat branch atau Preview.
- Migration `secure_public_content_rls_keep_published_materials_readable` mengaktifkan RLS pada `announcements` dan `study_materials`, menghapus empat policy lama per tabel yang memberi akses publik untuk SELECT/INSERT/UPDATE/DELETE, lalu menggantinya dengan:
  - `announcements`: anon/siswa hanya dapat membaca baris `is_active = true`; admin dapat membaca seluruh baris dan melakukan INSERT/UPDATE/DELETE.
  - `study_materials`: anon/siswa hanya dapat membaca baris `status = 'published'`; admin dapat membaca seluruh baris dan melakukan INSERT/UPDATE/DELETE.
- Migration `harden_content_rls_helpers_and_table_grants` memindahkan helper pemeriksaan admin ke schema `private`, menghapus akses RPC publik untuk helper tersebut dan fungsi trigger, serta mencabut grant tulis/TRUNCATE/TRIGGER/REFERENCES dari `anon` dan pengguna biasa. Hak SELECT publik dan hak tulis authenticated tetap diberikan sesuai RLS.
- Proteksi tambahan pada `profiles`: policy UPDATE yang sebelumnya terlalu luas dihapus dan diganti dengan UPDATE hanya untuk profil sendiri. Trigger `protect_profile_role_changes` mencegah INSERT/UPDATE role selain `student` dari sesi non-`service_role`; perubahan role admin harus melalui layanan server tepercaya.
- Verifikasi SQL pascamigrasi:
  - RLS terkonfirmasi aktif pada `announcements`, `study_materials`, dan `profiles`.
  - Simulasi peran anon dapat membaca 14/14 materi published dan 14/14 `file_url` yang tersimpan; seluruh 14 URL merupakan tautan Google Drive/Google Docs.
  - Simulasi peran authenticated siswa menghasilkan `is_admin = false` dan tetap dapat membaca 14/14 materi serta 14/14 URL.
  - Simulasi admin mengembalikan `is_admin = true`; percobaan INSERT admin pada kedua tabel dijalankan dalam transaksi yang di-ROLLBACK, sehingga tidak meninggalkan data uji.
  - Tabel `announcements` saat audit memiliki 0 baris; karena itu belum ada pengumuman aktif yang dapat ditampilkan.
  - Supabase Security Advisor tidak lagi melaporkan helper RLS baru sebagai SECURITY DEFINER RPC publik. Peringatan yang tersisa berasal dari fungsi/tabel lain di luar dua tabel konten ini dan memerlukan audit terpisah.
- Batas verifikasi: akses baris dan URL diuji melalui simulasi role database; izin berbagi masing-masing file Google Drive (misalnya `Anyone with the link – Viewer`) tidak diubah dan tidak diverifikasi oleh migration ini. RLS tidak mengubah izin file pada Google Drive.
- Tidak ada file kode aplikasi yang diubah dalam pekerjaan ini. QA browser Production untuk halaman beranda, pusat sumber belajar, halaman detail materi, dan CMS admin masih perlu dilakukan pada sesi QA gabungan.


### Temuan keamanan profil yang perlu penanganan terpisah — 23 November 2026

- Pemeriksaan lanjutan setelah penguncian role menemukan policy SELECT lama pada `profiles` masih mengizinkan pembacaan publik untuk seluruh kolom.
- Tabel memiliki kolom `plain_password`; query agregat tanpa membaca atau menampilkan nilainya menemukan 35 dari 37 baris memiliki nilai pada kolom tersebut. Karena policy SELECT masih publik, nilai kolom itu berpotensi dapat dibaca melalui REST API oleh pihak yang tidak login.
- Nilai/password tidak dibaca, disalin, atau ditampilkan. Perubahan akses SELECT dan migrasi penghapusan/penanganan data kolom tersebut tidak dilakukan pada sesi ini karena berada di luar persetujuan terbatas yang diberikan (pengamanan role saja) dan memerlukan audit dependensi query `profiles` serta rencana perubahan kompatibel.
- Ini temuan keamanan prioritas tinggi yang perlu persetujuan dan pekerjaan terpisah segera. Jangan menganggap seluruh tabel `profiles` sudah aman; yang sudah diamankan pada tahap ini hanya UPDATE agar terbatas pada profil sendiri dan pencegahan eskalasi role.

### Pengamanan kolom password profil tanpa memutus cetak kartu login — 23 November 2026

- Setelah persetujuan pengguna, akses kolom profiles.plain_password dibatasi tanpa menghapus kolom, mengosongkan data, atau mengubah password akun siswa.
- Migration Production Supabase restrict_profiles_plain_password_column_access telah diterapkan. Grant SELECT tabel-level dicabut dari PUBLIC, anon, dan authenticated, lalu SELECT kolom profil yang diperlukan aplikasi diberikan kembali secara eksplisit: id, full_name, role, created_at, username, class_code, xp, level, badges, dan avatar_url. Kolom plain_password tidak diberikan kepada role browser.
- Akses server service_role tetap memiliki SELECT pada plain_password. API /api/admin/users/print-cards tetap memeriksa admin tepercaya melalui requireTrustedAdmin(), mengambil password hanya untuk siswa yang dipilih, dan mengirimkan data untuk proses cetak. Jalur pembuatan akun, impor massal, serta reset password yang menggunakan service-role tetap dapat menyimpan/memperbarui kolom tersebut.
- Semua pembacaan profil sisi browser yang sebelumnya menggunakan select('*') diganti menjadi daftar kolom eksplisit pada halaman beranda, profil, riwayat, latihan, analisis ujian, hasil ujian, dan monitor ujian. Query daftar siswa, LJK, rapor, dan dashboard admin yang sudah eksplisit tetap kompatibel.
- File aplikasi yang diperbarui: app/page.tsx, app/profile/page.tsx, app/history/page.tsx, app/practice/page.tsx, app/admin/exam/[id]/analysis/page.tsx, app/admin/exam/[id]/results/page.tsx, dan app/admin/exam/[id]/monitor/page.tsx.
- File migration yang dicatat pada GitHub main: supabase/migrations/20261123031203_restrict_profiles_plain_password_column_access.sql. Commit migration: 5afcf003f552a1e70d2dc85528338e93535d87d5. Commit terakhir kode aplikasi setelah koreksi query beranda: d76e8ac6c4dbecb045e44394fa6035f29847d7d3.
- Verifikasi SQL setelah migration:
  - anon: tidak memiliki table-level SELECT dan tidak memiliki SELECT pada plain_password; tetap dapat membaca kolom publik yang dibutuhkan (37 profil).
  - authenticated: tidak memiliki table-level SELECT dan tidak memiliki SELECT pada plain_password; tetap dapat membaca kolom profil yang dibutuhkan (37 profil).
  - service_role: tetap memiliki SELECT pada plain_password; pemeriksaan agregat menemukan 35 baris berisi password, tanpa membaca atau menampilkan nilainya.
  - Hasil pemeriksaan privilege: anon_password_select = false, authenticated_password_select = false, service_role_password_select = true.
- Deployment Vercel Production untuk commit kode terakhir 5d48746283857a776d42e1321d5f0a1d591aa8ee telah dikonfirmasi READY (deployment dpl_4uL33SG67H6nndtQyYW7eSRnFR3a); alias Production mencakup https://grisan.vercel.app/.
- Supabase Security Advisor setelah perubahan masih menampilkan peringatan lain yang tidak disebabkan oleh migration ini: RLS tanpa policy pada sejumlah tabel, mutable search_path pada dua fungsi, SECURITY DEFINER RPC yang dapat dipanggil anon/authenticated, serta leaked-password protection Auth yang belum aktif. Semua itu berada di luar cakupan perubahan profil ini dan perlu audit tersendiri.
- QA browser/runtime untuk halaman profil, daftar siswa, cetak kartu login, dan halaman ujian belum dilakukan. Sesuai arahan pengguna, QA aplikasi tetap dikumpulkan untuk sesi gabungan; verifikasi saat ini adalah build Production READY dan simulasi/cek privilege SQL.


### Penyeragaman font Arab dan Aksara Jawa — 23 November 2026

- Font Arab editor dan tampilan global dialihkan dari Noto Arabic Local ke file lokal `public/fonts/arabic/translit.ttf`, dengan nama CSS `Translit Arabic Local`. File font dimuat melalui `@font-face` dan tidak membutuhkan permintaan font eksternal.
- Tombol cepat Arab dan pilihan font toolbar diperbarui menggunakan `Translit Arabic Local`.
- Aturan editor dan global untuk Aksara Jawa dipastikan memakai satu keluarga font lokal `Nyk Ngayogyan Jejeg` dari `public/fonts/javanese/nyk%20Ngayogyan%20Jejeg.ttf`. Pemetaan kompatibilitas dipertahankan untuk konten lama yang masih menyimpan nama font sebelumnya.
- Perubahan kode dilakukan langsung pada branch `main`. Pengujian visual browser belum dilakukan; perlu dicek setelah deployment, terutama bentuk huruf Arab/harakat pada font Translit serta keseragaman aksara Jawa di editor, pratinjau, dan hasil soal.


- Status deployment untuk perubahan font: seluruh perubahan kode berada di `main`, dengan commit kode terakhir `77970d2cc7085d1775e4ee1ffbe40a1b68fd31f0`. Deployment Production terbaru yang dibuat otomatis berasal dari commit sebelumnya, sehingga belum memuat koreksi font paling akhir.
- Upaya membuat deployment Production untuk commit terakhir ditolak Vercel dengan HTTP 402 `api-deployments-free-per-day` (batas lebih dari 100 deployment per hari; Vercel meminta menunggu 24 jam). Tidak ada perubahan pengaturan billing/plan yang dilakukan. Setelah kuota tersedia, deploy ulang `main` ke Production; jangan gunakan Preview.

## 11. Audit akses, konsistensi guru, dan penilaian essay — 28–29 November 2026

### Perubahan penilaian essay yang sudah masuk ke main

- Commit: `79607382798eadf16e074b4fac366369598ec09a` — `Fix essay grading finalization and preserve CBT scores`.
- File aplikasi: `app/admin/exam/[id]/results/page.tsx` dan `app/exam/[id]/summary/page.tsx`.
- Pemeriksaan keberadaan jawaban menggunakan nilai yang benar-benar dikirim, dengan mengabaikan markup editor kosong dan whitespace. Tanda baca atau teks tidak lazim tetap dihitung sebagai jawaban; foto jawaban juga diperhitungkan.
- Nilai essay sementara 1 tidak otomatis disimpan sebagai nilai resmi. Guru dapat secara eksplisit mengesahkan nilai 1 untuk essay terjawab yang belum diedit melalui checkbox yang default-nya tidak dicentang.
- Perubahan nilai manual oleh guru, termasuk nilai 0, ditandai sebagai tindakan eksplisit dan disimpan. Guru juga tetap dapat memberi nilai manual pada jawaban kosong.
- Jika essay terjawab masih menunggu penilaian, nilai CBT yang sudah tersimpan dipertahankan; nilai pratinjau essay tidak menimpa `exam_sessions.score`. `score_override`, `bonus_points`, `teacher_score`, dan bonus guru tetap memakai jalur penyimpanan yang tersedia.
- Halaman ringkasan siswa mendahulukan nilai manual yang tersimpan sebelum menyimpulkan jawaban kosong bernilai 0.
- Tidak ada perubahan schema, migration, RLS, policy, grant, RPC, trigger, maupun data Supabase.
- Pemeriksaan statis kandidat mencakup aturan penyimpanan nilai sementara/manual dan pelestarian skor CBT. Uji fungsional/browser belum dilakukan; build READY saja tidak boleh dianggap sebagai QA runtime.
- Deployment yang dipicu dari commit ini tercatat sebagai `dpl_8zpVEFDbhNhtuTbjq79VUPZviAZb`. Status READY dan alias Production belum diverifikasi dengan bukti status deployment pada catatan ini; jangan mengklaim rilis/QA runtime selesai sebelum verifikasi tersebut.

### Konsistensi akses guru

- Pemeriksaan kode sebelumnya pada `lib/supabase/rekap-nilai-access.ts` dan `lib/supabase/trusted-admin.ts` menunjukkan akses admin tepercaya diberikan berdasarkan role admin, bukan pembatasan kelas.
- Penugasan kelas hanya digunakan sebagai filter/prioritas tampilan. Guru tetap dapat membantu dan berkolaborasi lintas kelas; tidak boleh dibuat menjadi batas otorisasi.
- Jika query penugasan kelas gagal, helper Rekap Nilai tidak mengubahnya menjadi penolakan akses global.
- Keputusan produk yang harus dipertahankan: seluruh guru memiliki hak admin setara, baik memiliki kelas tugas maupun tidak. Jangan memperkenalkan role guru terbatas atau membatasi operasi berdasarkan class assignment.
- Status: aturan inti helper sudah diperiksa; pemetaan seluruh halaman/API yang memakai pemeriksaan role masih perlu diselesaikan dalam audit akses menyeluruh. Tidak ada perubahan akses tambahan pada tahap audit ini.

### Snapshot audit database Production — 29 November 2026

Pemeriksaan bersifat read-only. Tidak ada SQL, migration, perubahan policy/grant/function/trigger, atau perubahan data yang dijalankan.

- Supabase Production tercatat memiliki 39 migration entries; folder migration pada `main` memiliki 28 file. Perbandingan versi saja menghasilkan 14 versi yang sama, 25 versi yang hanya tercatat di Production, dan 14 versi yang hanya ada di `main`. **Perbedaan versi ini belum membuktikan migration SQL hilang atau belum diterapkan**; isi migration dan riwayat aktual harus direkonsiliasi sebelum keputusan apa pun.
- Query policy menemukan policy dengan role `PUBLIC` dan operasi `ALL` pada sejumlah tabel, termasuk `answers`, `exam_sessions`, `exams`, `profiles`, `questions`, dan `subtests`. Temuan tersebut belum boleh langsung diberi label eksploit kritis tanpa menggabungkan status RLS per tabel, kondisi `USING/WITH CHECK`, grant efektif, serta jalur pemanggilan aplikasi.
- Pemeriksaan grant menunjukkan hak luas pada beberapa tabel untuk role `anon` dan `authenticated`, tetapi belum seluruh kombinasi tabel/operasi/kolom dipetakan terhadap kebutuhan aplikasi. RLS dan GRANT adalah dua lapisan terpisah; mencabut grant secara membabi buta dapat memutus operasi browser yang memang digunakan aplikasi.
- Trigger Production yang teridentifikasi antara lain proteksi perubahan role profil, proteksi field proktor/sesi ujian, timestamp server, label sitting ujian, dan penetapan sort order soal. Keberadaan trigger tersebut dicatat sebagai mekanisme yang harus dipertahankan dan dipahami sebelum perubahan terkait.
- Jalur browser yang sudah teridentifikasi mencakup CBT membaca paket/soal/sesi dan menyimpan jawaban; halaman ringkasan membaca sesi/jawaban/soal; halaman hasil guru mengelola penilaian; serta Live Monitor melakukan sebagian operasi sesi. Pemetaan pemanggil untuk semua tabel, RPC, API, Practice, Maze, Flashcard, XP, dan fitur lain belum lengkap.
- Area yang perlu diperiksa secara spesifik, bukan diasumsikan sebagai celah: apakah query soal siswa mengekspos kunci jawaban; apakah update profil sendiri dapat mengubah field sensitif selain role; apakah percobaan Practice dapat mengubah skor/status/XP secara langsung; serta ACL dan perilaku RPC SECURITY DEFINER.
- Rujukan teknis yang dipakai untuk menafsirkan temuan: dokumentasi resmi Supabase RLS dan Securing your API serta dokumentasi PostgreSQL Row Security. Prinsip penting: grant dan RLS berbeda; policy permissive digabung dengan OR; policy tanpa target role eksplisit berlaku untuk PUBLIC; dan operasi UPDATE juga membutuhkan policy SELECT yang sesuai.

### Evaluasi dan keputusan audit

- Jangan menganggap seluruh policy `PUBLIC ALL` atau grant luas sebagai temuan kritis secara otomatis. Tingkat risiko ditentukan dari akses efektif yang dapat dilakukan oleh role nyata, kondisi policy, kolom yang dapat dibaca/ditulis, dan jalur aplikasi yang terpapar.
- Jangan melakukan revoke grant, mengganti policy, memindahkan seluruh operasi browser ke API, atau membuat lapisan otorisasi baru sebelum matriks kebutuhan akses setiap fitur selesai dan diuji.
- Pertahankan operasi browser yang memang aman dan dibutuhkan melalui RLS yang tepat; operasi sensitif harus memakai jalur server tepercaya yang sudah ada bila memang diperlukan. Jangan mengubah arsitektur hanya demi keseragaman.
- Tidak ada perubahan database atau kode tambahan yang dilakukan selama audit read-only 29 November.

### Status pekerjaan dan batas pemeriksaan

| Area | Status saat catatan ini dibuat | Keputusan |
|---|---|---|
| Koreksi nilai essay dan pelestarian skor CBT | Implementasi masuk `main`; pemeriksaan statis dilakukan; QA runtime belum dikonfirmasi | Pertahankan implementasi; verifikasi deployment dan uji kasus penilaian dalam satu sesi |
| Akses guru lintas kelas | Helper utama telah diperiksa; seluruh caller belum dipetakan | Pertahankan hak setara guru; selesaikan pemetaan caller tanpa membatasi kelas |
| Inventaris policy dan grant | Temuan awal terkumpul; efektivitas per tabel belum lengkap | Evaluasi berdasarkan akses efektif; jangan melakukan revoke massal |
| Rekonsiliasi migration | Perbandingan versi tersedia; perbandingan isi belum selesai | Jangan menerapkan atau menghapus migration berdasarkan hitungan versi |
| RPC, API, dan akses kolom sensitif | Sebagian jalur teridentifikasi; inventaris lengkap belum selesai | Periksa caller dan dampak fitur sebelum keputusan |
| CBT, Live Monitor, Practice, Maze/Flashcard, XP, LJK, histori | Sebagian jalur sudah teridentifikasi; matriks lengkap belum selesai | Pertahankan alur yang berjalan; jangan ubah area yang belum terbukti bermasalah |

**Status keseluruhan:** audit keamanan lintas fitur belum boleh dinyatakan selesai. Inventaris awal sudah terkumpul, tetapi evaluasi akses efektif dan pemetaan caller belum lengkap. Status ini adalah kelanjutan dari pemeriksaan yang sudah dilakukan, bukan perintah untuk mengulang audit dari awal. Setiap area yang telah memiliki bukti dan keputusan di atas dianggap tercatat; buka kembali hanya jika ada bukti baru atau perubahan kode/database yang relevan.

**Langkah kerja berikutnya yang sudah ditetapkan:** lanjutkan dari hasil yang tercatat dengan menyelesaikan matriks akses efektif untuk tabel inti (`answers`, `exam_sessions`, `questions`, `profiles`) dan pemanggil kode terkait; setelah itu tutup evaluasi area tersebut dan masukkan keputusan final di dokumen ini. Jangan memperluas pencarian ke area lain sebelum hasil area inti dicatat. Tidak ada perubahan database, kode, merge, atau deployment tambahan yang otomatis disetujui oleh catatan ini.

---

### Matriks akses efektif empat tabel inti — pemeriksaan lanjutan 29 November 2026

**Sumber bukti:** query read-only langsung ke Supabase Production `twjdguiihtettgfwpivg` untuk status RLS, policy, privilege tabel/kolom, definisi trigger; serta pembacaan file pada GitHub `main`. Tidak ada percobaan tulis, penghapusan, atau pembacaan isi jawaban/password melalui SQL.

#### Hasil akses efektif

| Tabel | Kondisi Production yang terverifikasi | Jalur aplikasi yang cocok | Evaluasi |
|---|---|---|---|
| `questions` | RLS aktif; policy `Public Read Questions` (`SELECT USING true`) dan `Public Write Questions` (`ALL USING true WITH CHECK true`) berlaku untuk `PUBLIC`. `anon` dan `authenticated` memiliki SELECT/INSERT/UPDATE/DELETE efektif. Kolom `correct_option`, `correct_answer`, `correct_answers`, dan `explanation` dapat dibaca oleh anon dan authenticated. | `app/exam/[id]/page.tsx` memuat soal dengan `.select('*')`; `app/exam/[id]/summary/page.tsx` juga memuat `.select('*')`. | **Kritis.** Kunci jawaban dan pembahasan dapat dibaca melalui role publik, dan operasi tulis tabel soal tidak dibatasi ke guru tepercaya. Perlu menutup akses langsung ke kunci dan mutasi soal tanpa memutus kebutuhan baca soal siswa. |
| `answers` | RLS aktif; dua policy `ALL` dengan `USING true / WITH CHECK true`, policy public INSERT true dan SELECT true berlaku untuk `PUBLIC`. Policy `Siswa hanya akses jawaban miliknya` juga ada, tetapi policy permissive PUBLIC tetap memperluas akses. `anon` dan `authenticated` memiliki SELECT/INSERT/UPDATE/DELETE efektif. Kolom `user_answer`, `points_earned`, `teacher_score`, dan `teacher_bonus` dapat dibaca/ditulis authenticated; SELECT juga tersedia bagi anon. | CBT memakai browser untuk upsert jawaban; halaman ringkasan membaca jawaban; halaman hasil guru membaca, mengubah skor/bonus, dan menghapus jawaban saat reset. | **Kritis.** Pembatasan kepemilikan siswa tidak efektif selama policy PUBLIC true tetap ada. Data jawaban lintas siswa dan nilai manual dapat terpapar; record dapat dimutasi/dihapus melalui akses langsung. |
| `exam_sessions` | RLS aktif; dua policy `ALL` PUBLIC true, policy public INSERT true, dua policy public SELECT true dan policy public UPDATE true. `anon` dan `authenticated` memiliki SELECT/INSERT/UPDATE/DELETE efektif. Kolom `user_id`, `score`, `bonus_points`, `score_override`, `status`, `extra_time_seconds`, dan sebagian metadata sesi dapat dibaca/ditulis. | CBT membuat dan memperbarui sesi sendiri; hasil guru membaca/memperbarui nilai dan menghapus sesi; Live Monitor membaca semua sesi serta melakukan sebagian pause/force-submit/extend/reset. | **Kritis.** Policy siswa hanya sesi sendiri tidak membatasi akses efektif karena policy PUBLIC permissive. Nilai/sesi lintas siswa dapat terpapar dan beberapa field sesi dapat dimanipulasi langsung. Trigger yang ada hanya melindungi subset field/status; bukan pengganti policy akses baris. |
| `profiles` | RLS aktif. Policy SELECT PUBLIC true ada, tetapi grant SELECT dibatasi per kolom: anon/authenticated dapat membaca kolom profil umum yang dibutuhkan; `plain_password` tidak dapat dibaca oleh anon/authenticated. Role trigger menolak perubahan role oleh selain service_role. Policy UPDATE own membatasi baris ke `auth.uid() = id`; authenticated memiliki UPDATE kolom termasuk `xp`, `level`, `badges`, `class_code`, dan `plain_password`. Policy INSERT PUBLIC true ada. | Aplikasi browser membaca kolom profil eksplisit; profil sendiri dapat diperbarui; operasi admin akun memakai jalur server/service role. | **Sedang / perlu penguatan integritas.** Proteksi `plain_password` dari SELECT dan proteksi eskalasi role terkonfirmasi bekerja pada level privilege/trigger. Namun pengguna dapat mengubah sejumlah field profil sendiri yang semestinya mungkin dikelola server (XP/level/badges/class_code/plain_password). Policy INSERT publik perlu diperiksa bersama FK/auth signup flow sebelum diputuskan. Bukan bukti bahwa plain_password dapat dibaca. |

#### Proteksi trigger yang diverifikasi

- `answers.trg_answers_server_updated_at` hanya memaksa `updated_at` menggunakan waktu server; tidak membatasi pemilik atau nilai jawaban/skor.
- `exam_sessions.protect_exam_proctor_fields` melarang role non-service mengubah empat field proktor yang dilindungi dan mencegah resume dari paused/completed melalui jalur langsung.
- `exam_sessions.trg_exam_sessions_server_timestamps` mengatur timestamp dan jendela force-submit; definisinya tidak membatasi perubahan `score`, `score_override`, `bonus_points`, `user_id`, atau seluruh status.
- `profiles.protect_profile_role_changes` hanya melindungi perubahan kolom `role`; bukan XP, level, badges, class_code, atau plain_password.
- Trigger sort order pada `questions` hanya mengatur `sort_order` ketika insert; bukan otorisasi perubahan soal.

#### Kesimpulan prioritas — dibedakan dari temuan minor

1. **Kritis dan terverifikasi pada konfigurasi database:** policy PUBLIC true plus privilege efektif pada `questions`, `answers`, dan `exam_sessions`. Ini bukan sekadar temuan pola konfigurasi; query privilege menunjukkan anon dan authenticated memang memiliki operasi SELECT/INSERT/UPDATE/DELETE, sementara kondisi policy PUBLIC memperbolehkan seluruh baris.
2. **Dampak konkret pada fitur:** query siswa mengambil `questions.select('*')`, sehingga kolom kunci/pembahasan ikut diminta; halaman ringkasan dan guru juga mengambil data melalui browser. Tidak boleh sekadar menghapus akses SELECT atau mengubah semua query menjadi server tanpa rancangan kompatibilitas.
3. **Perbaikan harus mempertahankan alur:** siswa tetap dapat membaca konten soal yang diperlukan dan menyimpan jawaban/sesi miliknya; guru/admin tetap dapat mengelola semua kelas, menilai, memantau, reset, dan berkolaborasi lintas kelas. Otorisasi guru tetap berdasarkan role admin tepercaya, bukan penugasan kelas.
4. **Tidak ada perubahan otomatis dilakukan:** belum membuat migration atau mengubah policy/grant. Sebelum pelaksanaan, rancangan perlu membedakan konten soal aman untuk siswa dari answer key/explanation, jalur jawaban milik siswa dari penilaian guru, serta operasi sesi siswa dari operasi Live Monitor/admin. Uji allow/deny harus mencakup anon, siswa pemilik, siswa lain, guru/admin, dan server service_role.
5. **Profiles bukan temuan kritis setara tiga tabel di atas:** pembacaan plain_password tetap ditolak; role tetap dilindungi. Perubahan field XP/level/badges/class_code dan policy insert dicatat sebagai masalah integritas yang ditangani terpisah setelah tiga tabel kritis.

**Status matriks inti:** akses efektif untuk empat tabel sudah dievaluasi dari snapshot Production. Area `questions`, `answers`, dan `exam_sessions` ditetapkan sebagai prioritas perbaikan tertinggi; `profiles` ditetapkan sebagai penguatan integritas prioritas berikutnya. Pemeriksaan lanjutan tidak perlu mengulang query matriks ini kecuali ada perubahan Production atau bukti baru.

### Pemeriksaan caller dan dependensi kode tabel inti — 29 November 2026

Pemeriksaan lanjutan membaca file pada GitHub `main` dan mencocokkannya dengan objek Production Supabase. Ini pemeriksaan baca-saja; tidak ada kode aplikasi, migration, policy, grant, RPC, trigger, atau data yang diubah.

#### Caller langsung yang terverifikasi

| Area/file | Akses yang ditemukan | Dependensi yang wajib dipertahankan |
|---|---|---|
| `app/exam/[id]/page.tsx` | Membaca `questions`, membaca/membuat/memperbarui `exam_sessions`, menyimpan jawaban melalui `answers`; query soal memakai proyeksi luas dan perhitungan nilai dilakukan di browser. | Memuat konten soal, memulihkan sesi, autosave, submit, force-submit response, penilaian pilihan ganda/matriks, dan pemulihan local backup. Kunci jawaban tidak boleh lagi dikirim saat CBT aktif, sehingga perhitungan submit harus dipindah ke jalur server tepercaya secara bersamaan. |
| `app/exam/[id]/summary/page.tsx` | Membaca sesi, jawaban, dan soal untuk ringkasan serta pembahasan. | Siswa hanya boleh melihat hasil sesi miliknya. Kunci/pembahasan hanya diberikan sesuai aturan publikasi hasil; nilai manual pada jawaban kosong tetap dihormati. |
| `app/admin/exam/[id]/results/page.tsx` | Membaca data lintas siswa dan menulis nilai/bonus/override serta operasi reset. | Guru/admin tetap dapat menilai semua kelas, menyimpan nilai manual termasuk nol, bonus, override, mempertahankan nilai CBT, dan melakukan reset. |
| `app/admin/exam/[id]/monitor/page.tsx` | Membaca seluruh sesi/profil; update langsung untuk pause, force submit, tambahan waktu; delete sesi untuk reset; resume dan sebagian konfigurasi/riwayat melalui API. | Live Monitor, aksi massal, filter kelas (hanya filter tampilan), force submit, timer, tambahan waktu, resume, dan reset harus tetap bekerja. Operasi langsung yang dipertahankan harus memiliki policy/trigger khusus admin tepercaya. |
| `app/admin/exam/[id]/page.tsx` | CRUD `questions`, penghapusan jawaban untuk operasi tertentu, RPC urutan soal; membaca kunci dan pembahasan. | Editor soal, quick edit, duplikasi, hapus terpilih/semua, impor/ekspor, dan urutan soal hanya untuk admin tepercaya. |
| `app/admin/exam/[id]/analysis/page.tsx` | Membaca kunci soal, sesi, profil, dan jawaban untuk analisis. | Analisis tetap lintas kelas untuk admin; tidak boleh mengandalkan akses siswa ke kolom kunci. |
| `app/admin/exam/[id]/preview/page.tsx`, `app/admin/exams/[id]/preview/page.tsx` | Membaca kunci dan pembahasan untuk pratinjau admin. | Pratinjau admin harus tetap dapat melihat kunci; aksesnya harus admin-only. |
| `app/admin/exam/[id]/ljk-scanner/page.tsx` | Membaca kunci, profil, dan sesi untuk pemeriksaan/penilaian LJK. | Pemindaian dan koreksi LJK harus tetap memiliki akses admin lintas kelas. |
| `app/admin/exam/[id]/ljk-print/page.tsx` | Membaca soal dan profil untuk cetak LJK. | Cetak LJK tetap berjalan dengan proyeksi data minimum. |
| `app/admin/bank-soal/page.tsx` | Membaca kunci/pembahasan dan membuat salinan soal melalui tabel `questions`; memakai RPC urutan tipe CBT. | Pengelolaan bank soal dan duplikasi tetap admin-only. |
| `app/practice/[id]/page.tsx` | Membaca `questions.select('*')`; menggunakan kunci jawaban di browser untuk umpan balik langsung; memanggil RPC start/finish attempt. | Practice saat ini juga membutuhkan kunci untuk umpan balik/penilaian di sisi klien. Pemisahan kunci CBT tidak boleh memutus Practice; sediakan jalur kunci/penilaian khusus Practice atau pindahkan evaluasinya dengan desain tersendiri. Jangan menganggap Practice sudah aman hanya karena RPC attempt memeriksa pemilik. |
| `app/history/page.tsx` | Membaca sesi, jenis soal, dan jawaban siswa untuk riwayat serta status essay pending. | Riwayat harus dibatasi pada siswa yang login dan tetap menampilkan nilai/essay pending dengan benar. |
| `app/practice/page.tsx`, `app/profile/page.tsx` | Membaca/memperbarui profil; avatar diperbarui dari browser. | Hak ubah avatar dan kolom profil publik yang diperlukan tetap tersedia, tetapi XP/level/badge/class assignment tidak boleh dapat dimanipulasi siswa. Ini prioritas integritas terpisah. |

#### API, fungsi, dan trigger yang diperiksa

- API admin `proctor-events`, `proctor-settings`, `resume-session`, dan `session-notes` menggunakan `requireTrustedAdmin()`. Pola ini dapat dipakai untuk operasi sensitif tambahan tanpa membuat sistem role baru.
- API siswa `/api/exam/proctor-event` dan `/api/exam/session-note` memvalidasi sesi pemilik; keduanya perlu tetap kompatibel dengan pembatasan sesi.
- Migration/fungsi yang dibaca mencakup Practice attempt, force-submit/recovery, server timestamp/save stability, dan proctor monitoring. Fungsi `finalize_timed_out_force_submissions()` menghitung nilai dengan membaca kunci di database; perubahan penyimpanan kunci wajib memperbarui fungsi ini.
- RPC `start_practice_attempt` dan `finish_practice_attempt` memeriksa `auth.uid()` serta kepemilikan attempt. `finish_practice_attempt` menerima hitungan jawaban benar dan XP dari klien; ini merupakan batas integritas Practice tersendiri, bukan bagian yang boleh diubah diam-diam dalam perbaikan CBT.
- `abandon_practice_attempt(uuid)` adalah SECURITY DEFINER dan ACL Production masih memberi EXECUTE kepada `anon` serta `authenticated`. Definisi memfilter `user_id = auth.uid()`, sehingga pemanggilan anonim tidak dapat mengubah attempt milik pengguna. Rekomendasi: cabut EXECUTE anon pada batch RPC tersendiri setelah pemeriksaan dependensi; prioritasnya rendah dibanding tiga tabel inti.
- `move_question_order`, `get_cbt_question_type_order`, dan `save_cbt_question_type_order` adalah SECURITY DEFINER, memeriksa profil role admin, dan ACL yang diperiksa membatasi pemanggilan browser ke authenticated/service_role. Pertahankan pola role admin global.
- Constraint `answers_session_question_unique` dan `unique_session_question` sama-sama unik pada pasangan `(session_id, question_id)`; upsert yang memakai pasangan tersebut telah memiliki constraint pendukung. Tidak perlu menambah constraint duplikat.
- Trigger timestamp jawaban hanya mengatur `updated_at`; trigger sesi melindungi subset field proktor/status; trigger sort soal hanya mengatur sort order. Tidak satu pun menggantikan policy akses baris/kolom yang benar.

#### Koreksi rancangan teknis agar tidak merusak fitur

1. Jangan menghapus kolom kunci dari tabel `questions` atau mencabut SELECT tabel secara langsung sebelum semua konsumen kunci dipindahkan. Selain CBT dan ringkasan, Practice, analisis, pratinjau, scanner LJK, editor, bank soal, dan Force Submit memakai kunci.
2. Jalur paling aman adalah penyimpanan kunci privat dengan endpoint/fungsi terbatas sesuai konteks: evaluasi CBT server-side, Practice dengan umpan balik yang memang diperlukan, dan pembacaan admin untuk editor/analisis/LJK. Proyeksi soal siswa harus eksplisit dan tidak memuat kunci/pembahasan sebelum diizinkan.
3. Perhitungan CBT resmi tidak boleh lagi dipercaya dari nilai yang dikirim browser. Server menghitung dari jawaban tersimpan dan kunci privat; tetap mempertahankan tipe soal, skor parsial kompleks/matriks, essay pending, nilai CBT tersimpan, bonus, `teacher_score`, `teacher_bonus`, dan `score_override`.
4. Kebijakan `answers` harus memisahkan akses siswa pada sesi miliknya dari akses guru admin global. Field penilaian guru tidak boleh dapat ditulis siswa. Operasi reset guru tetap menghapus sesi/jawaban sesuai FK cascade.
5. Kebijakan `exam_sessions` harus memisahkan insert/read/update sesi milik siswa dari operasi admin. Field nilai resmi, pemilik, bonus, override, waktu tambahan, force-submit, dan status yang dikelola admin perlu perlindungan kolom/trigger yang sesuai. Pause/force-submit/extend/reset Live Monitor harus dipertahankan.
6. Setiap guru tetap admin penuh lintas kelas. `class_code` dan penugasan hanya untuk filter/prioritas, tidak pernah menjadi syarat RLS atau API.
7. Perubahan profil XP/level/badge/class_code dan audit policy INSERT profil tidak digabung ke batch kritis tiga tabel; pisahkan sebagai penguatan integritas setelah jalur inti stabil.

#### Checklist pemeriksaan final sebelum paket implementasi

- [x] Pemetaan caller utama CBT, ringkasan, hasil guru, Live Monitor, editor soal, analisis, pratinjau, LJK, bank soal, Practice, dan histori.
- [x] Pemeriksaan API admin proktor dan API siswa terkait sesi.
- [x] Pemeriksaan definisi RPC Practice/urutan soal dan ACL yang relevan.
- [x] Pemeriksaan constraint unik jawaban dan trigger inti.
- [x] Penetapan bahwa kunci soal dikonsumsi oleh lebih banyak fitur daripada CBT; pemisahan kunci harus mengikutsertakan Practice dan alat admin.
- [ ] Implementasi dan pengujian allow/deny belum dilakukan.
- [ ] Belum ada migration final untuk penyimpanan kunci privat, policy/grant baru, atau trigger proteksi field.
- [ ] Belum ada uji regresi browser CBT, Practice, Live Monitor, penilaian essay, LJK, analisis, dan editor setelah perubahan karena belum ada perubahan kode/database.

**Kesimpulan pemeriksaan:** pemetaan kode dan dependensi untuk tiga tabel kritis telah cukup untuk mengunci rancangan implementasi tanpa mencabut akses secara membabi buta. Temuan kritis database tetap terverifikasi; penyebab dan dampak kode kini dipetakan pada konsumen utama. Pemeriksaan ini bukan klaim bahwa aplikasi sudah diperbaiki atau diuji runtime. Tidak ada perubahan aplikasi/database/deployment dalam tahap ini. Lanjutkan ke penyusunan satu paket implementasi lengkap (kode + migration + uji) sebelum melakukan perubahan apa pun, dengan mempertahankan seluruh jalur di atas.


### Implementasi keamanan soal — tahap 1 (29 November 2026)

**Tujuan tahap:** menyiapkan salinan privat kunci jawaban/pembahasan tanpa mengubah jalur CBT yang sedang berjalan.

- Snapshot Production sebelum tahap ini: 1.672 baris soal, 24.237 jawaban, dan 628 sesi ujian. Semua soal memiliki setidaknya satu kolom kunci/pembahasan yang terisi.
- Migration `20261129090000_create_private_question_answer_keys.sql` menambahkan `private.question_answer_keys`, menyalin seluruh kunci/pembahasan yang ada, membatasi privilege tabel privat ke `service_role`, dan memasang trigger sinkronisasi INSERT/UPDATE/DELETE dari `public.questions`.
- Tahap ini **tidak** mengubah kolom, grant, policy, atau query pada `public.questions`; tidak mengubah `answers` atau `exam_sessions`; tidak mengganti perhitungan nilai; dan tidak mengubah aplikasi CBT/Practice. Karena itu, autosave, pemulihan sesi, submit, dan Force Submit yang sekarang tidak dialihkan atau diputus pada tahap persiapan ini.
- Validasi wajib setelah migration: jumlah baris dan kesamaan seluruh empat kolom kunci/pembahasan harus sama dengan `public.questions`; uji trigger insert/update/delete harus dilakukan dengan transaksi yang dapat di-rollback atau data uji terisolasi.
- **Batas tahap:** kunci pada `public.questions` masih dapat dibaca publik. Celah belum ditutup. Jangan mencabut akses lama sebelum tahap server-side CBT, Practice, admin, ringkasan, analisis, LJK, bank soal, dan Force Submit selesai serta lulus uji regresi.
- Tidak ada deployment aplikasi pada tahap 1 karena tidak ada file aplikasi yang berubah. Deployment tidak boleh dipakai sebagai pengganti uji runtime.


#### Hasil pelaksanaan tahap 1

- [x] Commit kode/migration pada `main`: `4ec722b3b9eac500296a41f5752986766948c34c` — `security: prepare private question answer key mirror`.
- [x] Migration berhasil diterapkan pada Supabase Production; tercatat sebagai `20261129063202_create_private_question_answer_keys`.
- [x] Validasi pascamigrasi: 1.672 baris di `public.questions`, 1.672 baris di `private.question_answer_keys`, 0 baris berbeda, dan 0 baris yatim.
- [x] Uji sinkronisasi trigger dengan UPDATE identik dalam transaksi yang di-rollback: 0 ketidaksesuaian setelah trigger.
- [x] Kolom dan policy lama `public.questions` tidak diubah; tabel `answers` dan `exam_sessions` tidak diubah.
- [x] Tidak ada perubahan aplikasi atau deployment. Alur CBT/Practice yang berjalan tetap memakai jalur lama.
- [ ] Belum dilakukan uji anon/siswa terhadap tabel privat melalui Data API; belum dilakukan karena belum ada consumer server baru. Privilege tabel telah dibatasi ke `service_role`.
- [ ] Tahap berikutnya: implementasi jalur server-side untuk CBT dan Force Submit, kemudian Practice serta konsumen admin/hasil. Setelah seluruh konsumen beralih dan diuji, baru tutup akses publik pada kolom kunci di `public.questions`.


#### Tahap 2 — Force Submit membaca kunci privat

- [x] Fungsi `private.finalize_timed_out_force_submissions()` dialihkan dari kolom kunci di `public.questions` ke `private.question_answer_keys`.
- [x] Fungsi memeriksa kelengkapan kunci privat untuk seluruh soal non-essay sebelum memfinalisasi sesi. Jika ada kunci yang hilang, proses gagal-tertutup dan tidak menghasilkan nilai yang keliru.
- [x] Rumus PG, PG kompleks (parsial dengan pengurangan pilihan salah), dan matriks dipertahankan; essay/uraian tetap di luar penilaian otomatis.
- [x] Simulasi transaksi dengan data ujian sintetis: PG benar, PG salah, PG kompleks parsial, matriks parsial. Hasil yang diharapkan 62,5 dan 1 jawaban benar; fungsi menghasilkan hasil tersebut.
- [x] Seluruh fixture simulasi di-ROLLBACK; tidak ada ujian, sesi, atau jawaban simulasi yang tertinggal di Production.
- [x] Migration Production berhasil diterapkan: `20261129095000_force_submit_uses_private_answer_keys`.
- [x] Verifikasi pascamigrasi: definisi fungsi membaca `private.question_answer_keys`; 1.672 soal dan 1.672 kunci privat tetap utuh.
- [x] Kondisi CBT nyata sebelum/sesudah: 1 sesi aktif dan 28 jawaban aktif tetap sama; 3.727 jawaban bernilai manual tetap sama.
- [ ] Belum menutup akses publik pada kunci lama. Browser CBT, ringkasan, Practice, dan admin masih perlu dialihkan secara bertahap sebelum pembatasan kolom kunci publik.
- [ ] Tidak ada deployment aplikasi pada tahap ini; hanya fungsi database terjadwal yang berubah. Ujian aktif tidak disentuh.


#### Tahap 3 — Penilaian submit CBT di server (implementasi awal)

- [x] Menambahkan endpoint server `POST /api/exam/complete`. Endpoint memverifikasi login dan kepemilikan sesi dari cookie Supabase; browser tidak dapat mengirim nilai atau kunci jawaban sebagai sumber nilai.
- [x] Menambahkan fungsi `public.complete_exam_session_server(uuid)` dengan hak EXECUTE hanya untuk `service_role`. Pemeriksaan ACL Production: anon = tidak, authenticated = tidak, service_role = ya.
- [x] Fungsi menghitung PG, PG kompleks (parsial dengan pengurangan pilihan salah), dan matriks dari jawaban tersimpan serta `private.question_answer_keys`; essay/uraian tetap tidak masuk nilai otomatis.
- [x] Fungsi mengunci baris sesi dan bersifat idempoten untuk sesi yang sudah selesai. Sesi paused hanya dapat diselesaikan dari endpoint bila Force Submit memang berstatus requested.
- [x] Perubahan halaman CBT membatasi proyeksi `questions` hanya ke kolom konten/metadata; `correct_option`, `correct_answer`, `correct_answers`, dan `explanation` tidak lagi diminta oleh halaman ujian siswa.
- [x] Submit browser tetap menjalankan flushAutosave dan pemeriksaan status sebelum meminta server menyelesaikan ujian. Cadangan lokal baru dihapus setelah server mengonfirmasi selesai.
- [x] Simulasi transaksi rollback: PG benar 2 poin, PG salah 0, PG kompleks parsial 1, matriks parsial 2; nilai otomatis 62,5 dan total benar 1. Essay kosong dengan `teacher_score=1` serta `teacher_bonus=2` tetap tidak berubah. Semua fixture di-ROLLBACK.
- [x] Uji awal menemukan benturan nama variabel record PL/pgSQL dengan alias tabel; fungsi diperbaiki melalui migration `20261129113000_fix_cbt_completion_scoring_record`.
- [x] Uji lanjutan menambahkan soal objektif yang tidak dijawab. Ditemukan dan diperbaiki risiko record jawaban yang belum terisi melalui migration `20261129120000_handle_unanswered_questions_in_cbt_server_scoring`; fungsi memakai target kolom nullable sehingga soal kosong mendapat 0 tanpa menggagalkan submit.
- [x] Simulasi akhir transaksi rollback dengan satu soal objektif kosong: nilai 50 dari 10 poin bobot objektif (5 poin didapat), total benar 1; essay kosong tetap menyimpan `teacher_score=1` dan `teacher_bonus=2`.
- [x] Verifikasi pascaimplementasi: 1 sesi aktif, 28 jawaban aktif, 1.672 soal publik, dan 1.672 kunci privat tetap ada. Tidak ada sesi ujian aktif yang disentuh.
- [ ] Belum ada build/deployment atau uji browser nyata. Perubahan aplikasi masih di GitHub `main`, belum dipasang di Vercel Production.
- [ ] Ringkasan siswa, Practice, halaman hasil guru, Live Monitor, editor, analisis, LJK, dan bank soal masih perlu dimigrasikan sebelum hak baca kunci lama di `public.questions` ditutup.
- [ ] Belum mengubah RLS/kolom tabel `answers` dan `exam_sessions`; jangan anggap seluruh celah keamanan sudah tertutup.

**Batas aman tahap 3:** jangan deploy ke Production sebelum build dan uji integrasi lengkap. Perubahan CBT ini belum aktif di situs live; CBT live masih menggunakan bundle sebelumnya.

## 10. Pengamanan ringkasan hasil CBT — 29 November 2026

- [x] Ditambahkan RPC private.get_exam_summary_payload(uuid, uuid, uuid) dan wrapper public.get_exam_summary_payload(...) untuk mengambil payload hasil hanya melalui server dengan role service_role.
- [x] RPC memverifikasi sesi berdasarkan ID sesi, paket ujian, pemilik siswa, dan status completed.
- [x] Hak EXECUTE RPC dicabut dari public, anon, dan authenticated; verifikasi Production menunjukkan ketiganya tidak dapat mengeksekusi, sedangkan service_role dapat.
- [x] Ditambahkan endpoint GET /api/exam/summary. Endpoint mengambil identitas user dari cookie sesi server, memanggil RPC menggunakan service-role key, menghitung hasil di server, dan menghapus semua kolom kunci dari payload sebelum dikirim ke browser.
- [x] Kunci jawaban dan pembahasan hanya disertakan jika show_results dan show_explanations sama-sama mengizinkan. Jika pengaturan tidak mengizinkan, field kunci tidak dikirim.
- [x] Halaman app/exam/[id]/summary/page.tsx kini memuat hasil melalui endpoint server, bukan lagi query langsung questions.select('*').
- [x] Perhitungan server mempertahankan skor PG, PG kompleks parsial dengan pengurangan pilihan salah, matriks benar/salah parsial, serta penilaian essay manual termasuk jawaban kosong yang mendapat teacher_score.
- [ ] Build aplikasi dan QA browser belum dijalankan. Belum ada deployment Vercel dari perubahan ini.
- [ ] Pengamanan Practice masih terbuka. Jangan mencabut akses kunci publik sampai seluruh consumer termasuk Practice dan halaman guru/admin telah dipindahkan dan diuji.
- [ ] Jangan menganggap tahap ini sebagai rilis Production tervalidasi sampai build dan smoke test runtime selesai.

Commit kode: f8481efbc8b2a4b0d6dfbe7f93d9dc2a47958c3b (endpoint) dan 65d89bdad510167d6ac976fc30cc3373b3c4bcc2 (integrasi halaman).
Migration Production: 20261129130000_secure_exam_summary_payload dan 20261129131000_expose_service_only_exam_summary_rpc.


### Koreksi build dan status deployment ringkasan CBT — 29 November 2026

- [x] Build pertama pada commit 65d89bd gagal karena konfigurasi route dynamic tidak kompatibel dengan Cache Components; perubahan itu belum menggantikan deployment Production sebelumnya.
- [x] Build berikutnya menunjukkan route perlu keluar dari prerender saat membaca request URL. Pemanggilan connection() dipindahkan ke awal handler, di luar try/catch, agar sinyal bailout tidak tertangkap sebagai error aplikasi.
- [x] Normalisasi jawaban essay kosong disamakan dengan pembersihan tag HTML, entity spasi, dan karakter zero-width sehingga jawaban kosong tetap terdeteksi kosong.
- [x] Build Production untuk commit 36312b4b2789fc80b6cb891c028d80e1d89e5157 berstatus READY; deployment dpl_Ah14xSXKhtyWpj5cs2cYcNQR5RZu, alias Production grisan.vercel.app.
- [ ] QA browser menggunakan akun siswa untuk hasil sesi milik sendiri, sesi milik orang lain, show_results=false, show_explanations=false, dan essay kosong dengan teacher_score belum dilakukan. READY hanya membuktikan build berhasil.
- [ ] Practice, admin/guru, monitor, bank soal, LJK, dan consumer lain belum seluruhnya dipindahkan. Kunci publik tetap terbuka sementara.


## 11. Pengamanan Practice quiz — 29 November 2026

- [x] Halaman app/practice/[id]/page.tsx tidak lagi mengambil kunci jawaban atau pembahasan pada query awal soal quiz. Query quiz memakai daftar kolom eksplisit; mode Maze dan Flashcard tetap menerima konten yang memang dibutuhkan.
- [x] Ditambahkan POST /api/practice/check. Endpoint memverifikasi user dari sesi server, menolak cross-origin mutation, lalu menjalankan pemeriksaan melalui service-role RPC.
- [x] Jawaban PG, PG kompleks, dan matriks benar/salah diperiksa menggunakan private.question_answer_keys. Browser tidak lagi menentukan benar/salah atau jumlah XP.
- [x] XP jawaban dan bonus combo dihitung server. Soal yang dilewati dicatat tanpa dihitung sebagai jawaban; menjawab ulang soal tertunda mengubah catatan tersebut menjadi jawaban final.
- [x] Kunci dan pembahasan Practice hanya dikirim melalui endpoint setelah soal dijawab, untuk mempertahankan umpan balik belajar setelah submit. Endpoint feedback memeriksa kepemilikan attempt dan adanya jawaban final.
- [x] Ditambahkan finish_practice_quiz_attempt(uuid). Nilai, jumlah benar, dan XP diambil dari practice_attempt_answers di server, bukan angka kiriman browser. RPC lama tetap dipakai Maze/Maze V2 dan belum dimigrasikan.
- [x] Tabel practice_attempt_answers menggunakan RLS tanpa policy untuk anon/authenticated; jalur tulis baru hanya memakai service_role. Kolom correct_answer tetap NULL pada catatan baru.
- [x] Simulasi transaksi rollback PG: 4 jawaban benar dari 5 soal (1 dilewati) menghasilkan nilai 80, 4 jawaban dihitung, XP 44; kolom correct_answer seluruhnya NULL.
- [x] Simulasi transaksi rollback PG kompleks dan matriks: pemeriksaan benar menghasilkan nilai 100 dan XP sesuai aturan 15 per jawaban plus bonus combo. Simulasi matriks terpisah berhasil setelah koreksi fungsi hitung jumlah kunci.
- [x] Seluruh simulasi memakai attempt sintetis dalam transaksi rollback; tidak ada attempt Practice nyata atau profil siswa yang diubah.
- [x] Build Production commit 8baf70fae9b3cc08f08bddf64b13c920e8d5e1f7 berstatus READY pada deployment dpl_C7XeR6xUrVcUoQ5WWUFmn1Nc92Ly.
- [ ] QA browser dengan akun siswa untuk PG, PG kompleks, matriks, skip/review, XP, dan finish belum dilakukan. Build READY bukan bukti alur runtime telah lolos.
- [ ] Maze/Maze V2 masih memakai finish_practice_attempt lama; Flashcard menggunakan RPC sesi tersendiri. Consumer admin/guru, monitor, analisis, LJK, dan bank soal belum seluruhnya dimigrasikan.
- [ ] Akses kunci publik belum dicabut. Tunggu seluruh consumer dimigrasikan dan regresi lengkap sebelum perubahan ACL kolom publik.

## 12. Migrasi halaman hasil dan penilaian guru — 29 November 2026

- [x] Ditambahkan RPC `public.get_admin_exam_questions(uuid)` untuk menggabungkan konten soal dari `public.questions` dengan kunci/pembahasan dari `private.question_answer_keys`. EXECUTE hanya diberikan kepada `service_role`; anon dan authenticated tidak dapat memanggil RPC.
- [x] Ditambahkan endpoint `GET /api/admin/exam/questions?examId=...`. Endpoint memverifikasi sesi dan role admin melalui `requireTrustedAdmin()`, memvalidasi UUID ujian, memanggil RPC memakai service-role client, serta mengirim respons dengan cache dinonaktifkan.
- [x] Halaman `app/admin/exam/[id]/results/page.tsx` tidak lagi meminta `questions.select('*')` dari browser. Soal beserta kunci untuk analisis dan penilaian guru dimuat melalui endpoint server terverifikasi.
- [x] Filter kelas pada halaman hasil memprioritaskan penugasan wali kelas saat halaman dibuka (satu kelas langsung dipilih; beberapa kelas memakai `Kelas Prioritas Saya`). `Semua Kelas` dan kelas lain tetap dapat dipilih. Filter hanya prioritas tampilan/cakupan tindakan yang dipilih, bukan batas akses atau hak kolaborasi.
- [x] Aturan nilai essay yang sudah ada tidak diubah: essay kosong tetap dapat diberi `teacher_score`, `teacher_bonus`, bonus sesi, dan `score_override`; penyimpanan penilaian manual tetap memakai jalur yang telah ada.
- [x] Verifikasi Production database: 1.672 soal publik, 1.672 kunci privat, 0 kunci hilang. Uji fungsi pada ujian sintetis yang sudah ada mengembalikan 50 soal termasuk kolom kunci dan pembahasan. ACL: anon=false, authenticated=false, service_role=true.
- [x] Tidak ada data ujian, sesi CBT, jawaban siswa, atau attempt Practice yang diubah oleh pengujian ini.
- [ ] Build Production untuk commit `44e5d173ab5066b992d674d84f14e12e1f7a0563` sedang berjalan; tunggu hasil READY/ERROR sebelum menyatakan deployment berhasil.
- [ ] QA browser halaman hasil/penilaian belum dilakukan, termasuk membuka detail peserta, menyimpan nilai essay kosong, bonus, override, bulk grading, dan ekspor.
- [ ] Hak akses global saat ini tetap mengikuti role `admin` pada `requireTrustedAdmin()`. Snapshot Production menunjukkan role profil hanya `admin` (9 akun) dan `student` (30 akun); dua akun yang tertaut ke penugasan guru saat ini juga ber-role admin. Belum ada identitas role `teacher` terpisah yang dapat dipakai untuk mengotorisasi guru non-admin tanpa menebak akun siswa. Perlu penetapan identitas/role guru secara eksplisit sebelum membuka akses global kepada akun non-admin.
- [ ] Akses kunci lama pada `public.questions` belum dicabut. Konsumen admin lain (analisis terpisah, editor/bank soal, pratinjau, LJK, Live Monitor, Maze/Maze V2, dan consumer lainnya) masih harus dimigrasikan dan diuji.


## 13. Pemindahan konsumen admin lain ke kunci privat — 29 November 2026

- [x] Editor soal `app/admin/exams/[id]/questions/page.tsx` mengambil soal/kunci melalui `/api/admin/exam/questions`, termasuk saat memilih sumber impor bank soal.
- [x] Halaman analisis ujian, cetak LJK, pemindai LJK, pratinjau admin (dua jalur route), dan halaman pengelolaan ujian lama dialihkan ke endpoint admin terverifikasi yang membaca mirror privat.
- [x] Duplikasi paket pada halaman Bank Soal tidak lagi membaca kolom kunci langsung dari browser; sumber soal dibaca melalui endpoint admin.
- [x] Impor soal bank untuk Practice dialihkan ke endpoint `/api/admin/practice/question-bank`.
- [x] Ditambahkan RPC `public.get_admin_practice_question_bank(uuid, integer)` dan endpoint server yang memerlukan `requireTrustedAdmin()`. RPC hanya dapat dieksekusi oleh `service_role`; pemanggilan anon/authenticated tidak diberikan.
- [x] Migration Production `20261129160000_admin_practice_question_bank_private_keys` berhasil diterapkan. Uji Production mengembalikan 150 soal dengan kunci dan metadata paket; privilege EXECUTE hanya untuk postgres/service_role.
- [x] Filter prioritas wali kelas pada halaman hasil dipulihkan: satu kelas otomatis dipilih; beberapa kelas mendapat opsi gabungan prioritas; guru tetap dapat memilih kelas lain atau Semua Kelas.
- [x] Build Production commit `5386925d1e5277507ebf4329fc05301903552e09` berstatus READY; perubahan halaman admin dan role Guru ikut terkompilasi dalam build tersebut.
- [ ] QA browser untuk seluruh halaman admin yang dialihkan masih belum dilakukan.
- [ ] Masih ada operasi INSERT/UPDATE soal yang menulis kolom kunci langsung dari browser pada editor dan bank soal. Jangan mencabut akses tulis kolom kunci publik sebelum operasi tulis tersebut dipindahkan ke endpoint server.
- [ ] Halaman preview/pemantauan dan Practice lama harus diuji regresi, termasuk import bank soal, ekspor, cetak LJK, dan pemindaian.
- [ ] Akses kunci publik belum dicabut. Tahap ini baru memindahkan pembacaan pada konsumen admin yang teridentifikasi, bukan menutup celah sepenuhnya.

## 14. Penetapan role Guru dengan hak global setara Admin — 29 November 2026

- [x] Menambahkan nilai enum `teacher` pada `public.user_role` melalui migration `20261129170000_add_teacher_global_admin_role` di Production.
- [x] `requireTrustedAdmin()` kini menerima role `admin` maupun `teacher`; keduanya memakai hak kelola global yang sama. Penugasan kelas tidak menjadi syarat otorisasi.
- [x] Layout `/admin` menerima role `teacher` pada seluruh halaman, bukan hanya Rekap Nilai.
- [x] API pembuatan, pengubahan, dan impor massal akun menerima role `teacher`.
- [x] Halaman Manajemen Pengguna menyediakan pilihan `TEACHER (Guru — Akses Global)` serta filter role Teacher.
- [x] Trigger `prevent_profile_role_escalation()` tetap melindungi perubahan role dari browser; hanya layanan admin tepercaya/service role yang dapat menetapkan role.
- [ ] Belum ada akun yang otomatis diubah menjadi `teacher`. Snapshot Production sebelum tahap ini hanya memperlihatkan role `admin` dan `student`; dua akun yang terhubung ke penugasan wali kelas sudah ber-role admin. Beberapa baris penugasan guru tidak memiliki `user_id` yang cocok dengan profil, sehingga tidak aman menebak akun pemiliknya.
- [ ] Admin perlu menetapkan role `teacher` pada akun guru yang benar melalui Manajemen Pengguna. Setelah ditetapkan, guru memperoleh hak global setara admin walaupun tidak memiliki penugasan kelas; penugasan hanya menentukan filter prioritas.
- [x] Build Production commit `5386925d1e5277507ebf4329fc05301903552e09` berstatus READY dan mencakup perubahan role Guru.
- [ ] QA login menggunakan akun role `teacher` belum dilakukan karena belum ada akun guru yang ditetapkan dengan role tersebut. Jangan menetapkan akun siswa secara massal.

## 2026-11-29 — Pengamanan akses tabel inti CBT dan latihan

Status: **sudah diterapkan di Production dan lulus simulasi database pasca-migrasi**. Catatan ini diperbarui 29 November 2026; QA browser penuh masih belum dilakukan.

- Kunci jawaban dan pembahasan sudah memiliki penyimpanan privat serta penilaian CBT/practice sisi server pada rangkaian migrasi sebelumnya.
- Pemeriksaan langsung database menemukan kebijakan PUBLIC yang masih permisif dan hak TRUNCATE/CRUD untuk anon serta authenticated pada tabel inti. Migrasi pengamanan berikutnya mengganti kebijakan tersebut dengan akses siswa per sesi dan akses guru/admin global.
- Semua guru/admin tetap memiliki hak pengelolaan global; tidak ada pembatasan berdasarkan kelas.
- Autosave jawaban CBT tetap menggunakan upsert untuk sesi milik siswa. Kolom nilai otomatis, nilai guru, dan bonus guru dilindungi dari perubahan oleh siswa.
- Pembuatan sesi siswa dibatasi pada sesi baru miliknya sendiri; perubahan status, nilai, bonus, force-submit, dan pengaturan proktor tetap dikelola guru/admin atau server.
- Akses kunci soal dan pembahasan untuk ujian/latihan kuis dilayani melalui endpoint server. Konten penjelasan untuk Maze/Flashcard diambil melalui endpoint khusus yang hanya melayani aktivitas belajar tersebut.
- practice_attempt_answers tidak diberikan akses langsung ke browser; penyimpanan dan penilaian tetap melalui fungsi server.
- QA wajib setelah migrasi: anon ditolak; siswa hanya dapat membaca sesi/jawaban sendiri; autosave dan submit CBT tetap berhasil; force-submit dan pemulihan sesi tetap berjalan; guru dapat mengelola semua kelas, memantau, memberi nilai essay termasuk jawaban kosong, bonus, override, dan menghapus sesi; latihan kuis, Maze, dan Flashcard tetap berjalan.

### Verifikasi Production pasca-penerapan — 29 November 2026

- [x] Migration pengamanan tabel inti diterapkan; versi yang tercatat pada riwayat Supabase adalah `20261129092724`, dengan file repositori `supabase/migrations/20261129180000_harden_core_table_access.sql`.
- [x] Migration `20261129120130_align_teacher_global_admin_and_exam_writes` diterapkan untuk menyelaraskan kebijakan global Admin/Guru, akses dokumen sekolah, penandatangan, foto jawaban, dan kebijakan tulis paket ujian.
- [x] Role `teacher` telah ditambahkan melalui migration `20261129170000_add_teacher_global_admin_role`. Tidak ada akun siswa yang otomatis diubah menjadi Guru.
- [x] Simulasi transaksi rollback: siswa berhasil membuat sesi CBT sendiri dan menyimpan jawaban; perubahan nilai/bonus oleh siswa tetap ditolak; siswa tidak dapat membaca kunci jawaban atau data sesi peserta lain.
- [x] Simulasi role Guru: akses global ke paket, soal, sesi, jawaban, dan percobaan latihan berhasil; operasi uji dibatalkan dengan rollback.
- [x] Snapshot pemeriksaan: 1.672 soal, 1.672 kunci privat, 0 kunci hilang; 425 percobaan latihan berstatus `in_progress` pada saat snapshot. Angka ini adalah snapshot pemeriksaan, bukan klaim jumlah tetap.
- [ ] QA browser satu siklus CBT siswa, autosave, submit, hasil, dan regresi Practice/Maze/Flashcard tetap perlu dilakukan pada penggunaan nyata. Tidak ada klaim bahwa simulasi SQL menggantikan QA browser.
- [ ] QA login dengan akun Guru nyata belum dilakukan karena belum ada akun yang ditetapkan ber-role `teacher`. Penetapan akun harus dilakukan pada pengguna yang benar melalui Manajemen Pengguna.

### Koreksi preferensi kelas dan konsistensi tipe role — 29 November 2026

- Menyamakan preferensi kelas awal pada Penghargaan dengan pola Raport: satu kelas tugas aktif dipilih otomatis; lebih dari satu kelas tidak dipilih secara sewenang-wenang; tanpa penugasan, `profiles.class_code` menjadi fallback.
- Filter kelas tetap hanya preferensi tampilan. Seluruh kelas tetap tersedia bagi Admin/Guru.
- Tipe state edit role di Manajemen Pengguna diselaraskan dengan role yang didukung API: `student`, `admin`, dan `teacher`.
- Perubahan kode batch ini hanya menyentuh halaman Penghargaan, Manajemen Pengguna, dan catatan roadmap. Tidak mengubah alur CBT, Practice, Maze, Flashcard, database, atau kebijakan akses.
- Commit kode: `1030024f5d6aed15a85b7c49ec659f879a071cc9` (parent: `a389eabe1d7bb78ff03dfdeda66c7c78cc8f62eb`).
- Deployment Production: `dpl_gsAhw8sntKrK3ihDCi5x1Dj4rHbt`, status **READY**, target `main`, alias Production `https://grisan.vercel.app/`.
- Build: kompilasi berhasil, TypeScript selesai, 75 halaman statis berhasil dibuat.
- Smoke HTTP pascadeploy: `/`, `/admin/raport/penghargaan`, dan `/admin/users` merespons **200 OK**. Halaman admin berhenti pada pemeriksaan hak akses karena tidak tersedia sesi browser login untuk uji interaksi.
- Pemantauan runtime 1 jam: tidak ditemukan runtime error pada agregasi Vercel.
- QA interaktif setelah login tetap belum dilakukan; status READY dan HTTP 200 tidak dianggap sebagai pengganti pengujian alur kelas/pengguna.

---

## Penanda arsip dan rujukan silang — 5 Desember 2026

**STATUS DOKUMEN: ARSIP HISTORIS / BASELINE LAMA — BUKAN SUMBER STATUS TERBARU.**

Isi historis di atas tetap dipertahankan sebagai rekam keputusan dan kondisi pada tanggal masing-masing. Jika ada perbedaan antara catatan lama ini dengan bukti perkembangan yang lebih baru, jangan menimpa atau menganggap catatan lama sebagai kondisi saat ini. Cocokkan tanggal, commit, environment, dan bukti verifikasinya.

**Rujukan terbaru memakai catatan di [tka-platform-migration](https://github.com/hasanaskari88/tka-platform-migration).** Perkembangan dan hasil pemeriksaan di lingkungan Test wajib disinkronkan silang ke catatan terkait di repository ini agar dokumentasi tetap koheren dan mutakhir. Sebaliknya, perubahan source/Production yang memengaruhi analisis Test wajib dicatat kembali di `tka-platform-migration`.

Aturan lintas-arsip:
1. `tka-platform-migration` adalah rujukan kerja terbaru untuk rekonsiliasi Test, migrasi, dan catatan perkembangan lintas-environment.
2. `tka-platform` mempertahankan riwayat aplikasi/Production dan keputusan historis; setiap bagian terdahulu harus dibaca sesuai tanggal serta bukti yang menyertainya.
3. Setiap milestone atau koreksi material harus memiliki catatan bertanggal dan rujukan silang di kedua repository; jangan membuat register/roadmap paralel baru.
4. Bedakan dengan tegas `VERIFIED-SOURCE`, `VERIFIED-DB`, `VERIFIED-RUNTIME`, `RECORDED-HISTORICAL`, `UNVERIFIED`, dan `DISCREPANCY`. Build/deployment READY bukan bukti uji runtime.
5. Bila ada ketidaksesuaian, catat sebagai discrepancy, telusuri bukti terbaru di Test dan Production sesuai ruang lingkup, lalu perbarui kedua catatan tanpa menghapus jejak historis.
6. Sebelum melanjutkan pekerjaan, baca penanda ini dan catatan terbaru di `tka-platform-migration`; setelah ada perubahan di Test, lakukan sinkronisasi silang ke dokumen `tka-platform` yang terdampak.

**Pengingat wajib untuk sesi kerja berikutnya:** jangan menjadikan isi lama dokumen ini sebagai status terbaru tanpa memeriksa catatan di `tka-platform-migration`.


---

## Aturan kerja dan kesinambungan lintas sesi — 5 Desember 2026

**Prinsip utama: analisis boleh luas dan mendalam; implementasi harus sesederhana mungkin.** Referensi boleh dikembangkan untuk meningkatkan ketepatan, tetapi tidak otomatis memperluas ruang lingkup perubahan.

Alur wajib setiap kali pekerjaan dilanjutkan:
1. Baca catatan terbaru di `tka-platform-migration` dan periksa status repository/environment sebelum melanjutkan. Jangan mengulang analisis yang sudah selesai tanpa bukti baru atau alasan konkret.
2. Tentukan pekerjaan yang belum selesai saja; pisahkan masalah mendesak yang dapat merusak fungsi dari penyempurnaan kecil.
3. Periksa dampak lintas alur, izin, data, dan tampilan agar perubahan tidak menghalangi fitur yang sudah berfungsi.
4. Pilih perubahan kompatibel yang paling minimal. Gunakan ulang rute, otorisasi, struktur data, UI, dan policy yang tersedia. Jangan menambah tabel, peran, gerbang izin, lapisan status, pemeriksaan, query, atau workflow berulang tanpa kebutuhan yang terbukti.
5. Buat langkah pengguna tetap langsung: satu pengaturan menghasilkan satu alur kerja yang utuh; hindari input ganda dan pekerjaan dua kali.
6. Simulasikan dan verifikasi sebelum rilis. Bedakan bukti source, database, runtime, dan hal yang belum diuji. Build/deployment berhasil bukan pengganti uji interaksi runtime.
7. Gabungkan perubahan terkait menjadi satu batch yang siap. Hindari deployment kecil berulang dan jangan gunakan branch/Preview kecuali diminta secara khusus.
8. Setelah milestone material, catat perubahan, bagian yang tidak berubah, environment/commit/bukti, status verifikasi, hal yang belum selesai, dan langkah konkret berikutnya.
9. Sinkronkan catatan yang terdampak pada kedua repository. Pertahankan sejarah, tambahkan pembaruan bertanggal, dan tandai konflik sebagai `DISCREPANCY`. Jangan membuat register utama atau roadmap paralel.

**Kalimat pengingat untuk melanjutkan pekerjaan:** “Baca catatan terbaru, lanjutkan dari pekerjaan yang belum selesai, analisis boleh mendalam tetapi implementasi tetap sederhana dan minimal, lalu sinkronkan arsip.”

Aturan ini berlaku tetap dan bukan alasan untuk mengulang audit penuh pada setiap sesi.

Rujukan terbaru memakai catatan di `tka-platform-migration`. Perkembangan di lingkungan Test wajib disinkronkan silang ke dokumentasi `tka-platform` agar arsip tetap koheren dan mutakhir.
