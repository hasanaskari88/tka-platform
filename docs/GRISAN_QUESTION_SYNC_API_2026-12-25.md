# API sinkronisasi bank soal Grisan — 25 Desember 2026

## Tujuan
Menyediakan endpoint read-only server-to-server untuk Grisan Universe. Tidak mengubah alur CBT, login siswa, atau halaman bank soal yang sudah ada.

## Kontrak
- `GET /api/integrations/grisan/questions`
- Auth: `Authorization: Bearer <GRISAN_QUESTION_SYNC_TOKEN>`; token disimpan hanya sebagai secret server.
- Hanya paket dengan `exams.is_published = true` yang masuk snapshot.
- Response: `{ version: 1, packages: [...] }`.
- Metadata paket: id, title, subtest, description, activity_type, target_mode, show_results, published_at, questions.
- Payload soal mempertahankan field soal dan tipe aslinya; kunci serta penjelasan diambil dari `private.question_answer_keys`.
- Batas: 100 paket, 5.000 soal, 8 MiB. Paket terbit kosong atau kunci yang belum lengkap menggagalkan seluruh snapshot, bukan mengirim hasil parsial.
- `Cache-Control: no-store, private`; endpoint selalu memakai database production meskipun request membawa header pemilih database uji.

## Keamanan dan operasional
- RPC `get_grisan_question_snapshot()` memakai `SECURITY DEFINER`, `search_path` dibatasi, dan hak eksekusi hanya untuk `service_role`.
- Route membandingkan bearer token dengan `timingSafeEqual`; token tidak diterima dari query string atau body.
- Endpoint read-only: tidak menulis atau mengubah paket/soal.
- Grisan tetap mempertahankan snapshot cache lama jika sumber mengembalikan error, kosong, tidak lengkap, atau tidak valid.
- Sebelum aktivasi, set secret `GRISAN_QUESTION_SYNC_TOKEN` di environment Production TKA dan secret `TKA_QUESTION_SYNC_URL` + `TKA_QUESTION_SYNC_TOKEN` di server Grisan. Gunakan nilai token acak yang sama; jangan simpan di repository, browser, atau log.

## Pengujian kode
- `npm run test:grisan-question-sync` mencakup 22 assertion: kontrak versi, UUID paket/soal, root/paket/soal invalid, duplikasi, batas jumlah/ukuran, serta regresi grant SQL dan autentikasi endpoint.
- CI menjalankan TypeScript penuh dan ESLint pada seluruh file integrasi yang berubah. Lint seluruh repository belum dijadikan gate untuk batch ini karena saat ini masih memiliki ratusan pelanggaran lama di file yang tidak terkait; pelanggaran tersebut tidak disamarkan sebagai lulus.
- Setelah seluruh gate lulus, CI membuat ZIP source dari commit PR, menghitung SHA-256, dan mengunggah keduanya sebagai artifact GitHub Actions selama 90 hari. Arsip ini belum berarti Production aktif atau migration sudah diterapkan.
- Uji endpoint Production dengan token valid dan invalid serta sync manual Grisan dilakukan setelah migration dan secret tersedia.
- Belum ada issuer OIDC pada batch ini; SSO tetap batch terpisah.

## Status rilis kode — 25 Desember 2026
- PR #18 merged ke `main`; merge commit: `3e3355e90ebf7be9ae0d8f1abb0a976b32d62b49`.
- CI final PR run `51716544380` SUCCESS: 22 assertion kontrak, TypeScript penuh, ESLint file integrasi, dan pembuatan arsip source.
- Arsip GitHub Actions: artifact `17820748744`; SHA-256 `1e2417d094beb74418094c8081ecd94bd45639320d750cba86878866949fabd7`; retensi sampai 25 Maret 2027.

## Validasi lingkungan test — 25 Desember 2026
- Koneksi Supabase baru menampilkan project `tka-platform-test`, ref `wpwlnfnpxybspkobconj`, status `ACTIVE_HEALTHY`; ini **bukan bukti project Production**.
- Migration `20261225042926_grisan_question_sync_api` telah diterapkan pada project test tersebut saja.
- Snapshot RPC berhasil dijalankan pada database test: versi 1, 46 paket terbit, 1.783 soal; semua soal memiliki record kunci privat dan tidak ada paket terbit kosong.
- Pemeriksaan ACL membuktikan `anon` dan `authenticated` tidak dapat menjalankan RPC, sedangkan `service_role` dapat.
- Tidak ada data CBT yang diubah; migration hanya menambah fungsi read-only dan grant eksekusi terbatas.
- Endpoint HTTP dan token belum diuji di hosting karena project Vercel TKA belum tersedia pada koneksi deployment. OAuth Server, client OIDC, dan signing key asimetris juga belum dikonfigurasi.
- Jangan menyebut API atau SSO sudah live. Production TKA tetap menunggu project Production yang tepat, secret server, dan hosting Production.

## Gerbang aktivasi Production
1. Pastikan project Supabase Production TKA yang benar terhubung; jangan menganggap project test sebagai Production.
2. Terapkan migration yang sama di Production setelah verifikasi skema dan backup/rollback plan.
3. Set secret `GRISAN_QUESTION_SYNC_TOKEN` di hosting TKA dan `TKA_QUESTION_SYNC_URL` + `TKA_QUESTION_SYNC_TOKEN` di server Grisan.
4. Deploy endpoint, uji token valid/tidak valid, lalu jalankan sinkronisasi manual dan verifikasi jumlah paket/soal.
5. Aktifkan SSO terpisah setelah OAuth Server, signing key asimetris, client registration, dan callback selesai diuji.
