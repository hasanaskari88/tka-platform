# API sinkronisasi bank soal Grisan — status 25 Desember 2026

## Tujuan dan kontrak
Menyediakan endpoint read-only server-to-server untuk Grisan Universe tanpa mengubah alur CBT, login siswa, atau halaman bank soal yang sudah ada.

- Endpoint: `GET /api/integrations/grisan/questions`
- Auth: `Authorization: Bearer <GRISAN_QUESTION_SYNC_TOKEN>`; secret server-only.
- Hanya paket `exams.is_published = true`.
- Response: `{ version: 1, packages: [...] }`.
- Metadata paket: id, title, subtest, description, activity_type, target_mode, show_results, published_at, questions.
- Field soal dipertahankan; kunci/penjelasan diambil dari `private.question_answer_keys`.
- Batas 100 paket, 5.000 soal, 8 MiB. Paket kosong atau kunci tidak lengkap menggagalkan snapshot penuh.
- `Cache-Control: no-store, private`; endpoint tidak menerima token lewat query/body.

## Keamanan
- RPC `get_grisan_question_snapshot()` memakai `SECURITY DEFINER`, `search_path` terbatas, dan grant hanya ke `service_role`.
- Route membandingkan bearer token dengan `timingSafeEqual`.
- Endpoint hanya membaca; tidak mengubah paket, soal, atau hasil ujian.
- Receiver Grisan mempertahankan cache lama jika sumber gagal/kosong/tidak valid.
- Token tidak boleh masuk repository, browser, atau log.

## Pengujian kode
- `npm run test:grisan-question-sync`: 25 assertion mencakup versi, UUID, root/paket/soal invalid, duplikasi, batas jumlah/ukuran, grant SQL, autentikasi endpoint, dan konfigurasi Next.js Cache Components.
- CI menjalankan TypeScript penuh, ESLint file integrasi, dan membuat ZIP source + SHA-256 sebagai artifact.
- Lint seluruh repo tidak diklaim lulus; batch ini hanya mengunci file terkait karena repo memiliki pelanggaran lama di area lain.

## Kode dan arsip
- PR #18 merged ke `main`; merge commit `3e3355e90ebf7be9ae0d8f1abb0a976b32d62b49`.
- CI final PR run `51716544380` SUCCESS.
- Arsip PR: artifact `17820748744`; SHA-256 `1e2417d094beb74418094c8081ecd94bd45639320d750cba86878866949fabd7`.

## Validasi Supabase — test dan Production
### Database test
- Project `tka-platform-test`, ref `wpwlnfnpxybspkobconj`.
- Migration uji `20261225042926_grisan_question_sync_api` diterapkan.
- Snapshot: versi 1, 46 paket, 1.783 soal; semua kunci privat tersedia; tidak ada paket kosong.
- ACL: anon/authenticated ditolak; service_role diizinkan.

### Project TKA Production
- Project `TKA`, ref `twjdguiihtettgfwpivg`, region `ap-southeast-1`, status `ACTIVE_HEALTHY`.
- Skema `exams`, `questions`, dan `private.question_answer_keys` diverifikasi sebelum migrasi.
- Migration `20261225043318_grisan_question_sync_api` berhasil diterapkan.
- Snapshot RPC Production berhasil: versi 1, 46 paket, 1.783 soal, 1.783 soal memiliki field kunci jawaban.
- ACL Production terverifikasi: `anon=false`, `authenticated=false`, `service_role=true` untuk hak EXECUTE.
- Tidak ada data CBT yang diubah; migrasi hanya membuat/mengganti fungsi read-only dan grant terbatas.

## Validasi hosting dan temuan build
- Koneksi Vercel TKA berhasil terdeteksi; team `Heins14`, project `grisan`, terhubung ke repository `hasanaskari88/tka-platform`.
- Deployment Production terakhir yang ditemukan: `dpl_7TwBcnzXXyVvYyFX5nMX8zbfzBpH`, commit `e32f28268abe9cc51ec82085575d2ee3166d98f2`, status `ERROR`.
- Build log menunjukkan dua error yang sama: Route Segment Config `runtime` dan `dynamic` tidak kompatibel dengan `nextConfig.cacheComponents = true` pada `app/api/integrations/grisan/questions/route.ts`.
- Perbaikan batch: hapus deklarasi segment config tersebut; Route Handler tetap berjalan pada Node.js default dan memakai `await connection()` untuk pekerjaan request-time. Tambahkan regression assertions agar konfigurasi yang tidak kompatibel tidak kembali.
- Perbaikan sedang diajukan melalui PR; belum boleh dianggap live sebelum CI lulus dan Production deployment berstatus READY.

## Status aktivasi
**Database Production siap pada tingkat SQL; API HTTP belum live/teruji.**
- Secret `GRISAN_QUESTION_SYNC_TOKEN` belum dikonfigurasi pada hosting TKA.
- `TKA_QUESTION_SYNC_URL` dan token Grisan belum disetel pada server Grisan.
- Endpoint belum diuji dengan HTTP token valid/tidak valid; sync end-to-end Grisan belum dijalankan.
- OAuth Server, signing key asimetris, dan OIDC client belum dikonfigurasi. SSO tetap fitur terpisah dan tidak diaktifkan.

## Gerbang berikutnya
1. Selesaikan PR perbaikan build dan pastikan pemeriksaan CI khusus integrasi lulus.
2. Setelah merge, pastikan Vercel Production build TKA berstatus READY.
3. Set secret acak yang sama pada TKA `GRISAN_QUESTION_SYNC_TOKEN` dan Grisan `TKA_QUESTION_SYNC_TOKEN`; set `TKA_QUESTION_SYNC_URL` di server Grisan.
4. Uji bearer token valid dan invalid, lalu jalankan sync manual dan cocokkan jumlah paket/soal.
5. Setelah API stabil, konfigurasi OAuth Server TKA + asymmetric signing key dan Custom OIDC Provider Grisan, lalu uji dua akun sebelum membuka feature flag.
6. Jangan mengaktifkan feature flag atau mengklaim SSO/sinkronisasi live sebelum seluruh gerbang tersebut lulus.
