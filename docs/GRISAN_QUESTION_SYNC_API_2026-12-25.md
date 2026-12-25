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

## Pengujian
- `npm run test:grisan-question-sync` mencakup 22 assertion: kontrak versi, UUID paket/soal, root/paket/soal invalid, duplikasi, batas jumlah/ukuran, serta regresi grant SQL dan autentikasi endpoint.
- CI menjalankan TypeScript penuh dan ESLint pada seluruh file integrasi yang berubah. Lint seluruh repository belum dijadikan gate untuk batch ini karena saat ini masih memiliki ratusan pelanggaran lama di file yang tidak terkait; pelanggaran tersebut tidak disamarkan sebagai lulus.
- Setelah seluruh gate lulus, CI membuat ZIP source dari commit PR, menghitung SHA-256, dan mengunggah keduanya sebagai artifact GitHub Actions selama 90 hari. Arsip ini belum berarti Production aktif atau migration sudah diterapkan.
- Uji endpoint Production dengan token valid dan invalid serta sync manual Grisan dilakukan setelah migration dan secret tersedia.
- Belum ada issuer OIDC pada batch ini; SSO tetap batch terpisah.

## Status rilis — pembaruan 25 Desember 2026
- PR #18 merged ke `main`; merge commit: `3e3355e90ebf7be9ae0d8f1abb0a976b32d62b49`.
- CI final PR run `51716544380` SUCCESS: 22 assertion kontrak, TypeScript penuh, ESLint file integrasi, dan pembuatan arsip source.
- Arsip GitHub Actions: artifact `17820748744`; SHA-256 `1e2417d094beb74418094c8081ecd94bd45639320d750cba86878866949fabd7`; retensi sampai 25 Maret 2027.
- Kode sudah berada di `main`, tetapi endpoint belum dianggap live: repository ini belum terhubung ke project Vercel yang tersedia pada akun deployment, project Supabase TKA tidak tersedia pada workspace Supabase yang terhubung, migration belum diterapkan, dan secret Production belum disetel.
- Aktivasi Production harus dilakukan pada project TKA yang benar: terapkan migration, set `GRISAN_QUESTION_SYNC_TOKEN`, deploy aplikasi, lalu lakukan pengujian token valid/tidak valid dan sinkronisasi manual dari Grisan. Jangan mengaktifkan token di browser.
