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
- `npm run test:grisan-question-sync`: 26 assertion mencakup versi, UUID, root/paket/soal invalid, duplikasi, batas jumlah/ukuran, grant SQL, autentikasi endpoint, parsing bearer, dan konfigurasi Next.js Cache Components.
- PR #20 CI run `51734128397`: SUCCESS; npm ci, 26 assertion, `tsc --noEmit`, ESLint file integrasi, dan pembuatan arsip source semuanya lulus.
- CI PR khusus integrasi lulus. Lint seluruh repo tidak diklaim lulus; batch ini hanya mengunci file terkait karena repo memiliki pemeriksaan legacy lain.

## Kode dan arsip
- PR #18 API read-only merged ke `main`; commit `3e3355e90ebf7be9ae0d8f1abb0a976b32d62b49`.
- PR #20 build compatibility merged ke `main`; commit `10c069c7e437795be1d2c4e49d3dc6f32e7566d2`.
- CI PR #20: run `51734128397`.
- Arsip source PR #20: artifact `17828751580`, ukuran 4.754.155 bytes, SHA-256 `ec18aec5ac0fd67b84d0efe54f8be781a4d7075261a2e440f5d7ac3851adb395`, berlaku sampai 25 Maret 2027.
- [Unduh arsip source PR #20](https://api.github.com/repos/hasanaskari88/tka-platform/actions/artifacts/17828751580).
- PR #20 menghapus deklarasi Route Segment Config `runtime` dan `dynamic` yang tidak kompatibel dengan `cacheComponents: true`; `await connection()` memastikan pekerjaan dilakukan saat request, dan runtime Node.js adalah default Route Handler.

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

## Validasi hosting dan build
- Vercel team `Heins14`, project `grisan`, repository `hasanaskari88/tka-platform`; domain Production terverifikasi `grisan.vercel.app`.
- Deployment Production lama `dpl_7TwBcnzXXyVvYyFX5nMX8zbfzBpH` gagal pada commit `e32f28268abe9cc51ec82085575d2ee3166d98f2` karena `runtime` dan `dynamic` tidak kompatibel dengan Cache Components.
- Setelah perbaikan, Preview deployment commit PR `e121c0cd384663d7a3b53437baf23b0bb80954b1` berstatus READY; build selesai dan route `/api/integrations/grisan/questions` tercantum pada output Next.js.
- Commit perbaikan sudah masuk `main` melalui PR #20.
- Deployment Production commit `10c069c7e437795be1d2c4e49d3dc6f32e7566d2` berstatus READY; ID `dpl_ASstzdGwQZ5cvRdJ2kLqDqowwBR3`.
- Alias Production yang dikonfirmasi pada deployment READY: `https://grisan.vercel.app` (juga `grisan-heins14.vercel.app`). Build berhasil; route `/api/integrations/grisan/questions` muncul pada daftar route Next.js.
- Build log mencatat warning prerender `cookies()` pada route admin lama (`/admin/migrasi` dan `/api/admin/ai-usage`), tetapi tidak menggagalkan build. Dicatat sebagai temuan legacy terpisah, bukan perubahan PR #20.
- Build log Preview juga mencatat warning prerender route admin lama; build tetap berhasil. Warning itu tidak berasal dari route integrasi ini dan tidak mengubah cakupan PR #20.

## Status aktivasi
**Database Production dan deployment API siap; HTTP autentikasi dan sinkronisasi end-to-end belum diverifikasi.**
- Environment variable `GRISAN_QUESTION_SYNC_TOKEN` belum ada pada daftar environment Production Vercel TKA.
- `TKA_QUESTION_SYNC_URL` dan `TKA_QUESTION_SYNC_TOKEN` belum dikonfigurasi pada Supabase Edge Function Grisan; tool koneksi Supabase yang tersedia tidak menyediakan operasi pengelolaan secrets.
- Uji HTTP tidak dapat diselesaikan dari lingkungan ini: akses URL publik melalui pemeriksa web gagal dan jaringan runtime tidak dapat menyelesaikan DNS. Karena itu belum ada klaim hasil 401/200; sinkronisasi manual belum dijalankan.
- OAuth Server, signing key asimetris, dan OIDC client belum dikonfigurasi. SSO tetap fitur terpisah dan tidak diaktifkan.

## Gerbang berikutnya
1. Deployment Production commit #20 sudah READY dan alias `grisan.vercel.app` sudah terpasang.
2. Tambahkan secret acak yang sama sebagai TKA `GRISAN_QUESTION_SYNC_TOKEN` (Vercel Production) dan Grisan `TKA_QUESTION_SYNC_TOKEN` (Supabase Edge Function); set `TKA_QUESTION_SYNC_URL=https://grisan.vercel.app/api/integrations/grisan/questions` pada Edge Function Grisan.
3. Uji HTTP tanpa token (harus 401), dengan token salah (harus 401), dan dengan token benar (harus 200 + versi 1).
4. Jalankan sinkronisasi manual dari admin Grisan; cocokkan jumlah paket dan soal, pastikan cache lama tetap aman saat sumber gagal.
5. Setelah API stabil, konfigurasi OAuth Server TKA + asymmetric signing key dan Custom OIDC Provider Grisan, lalu uji dua akun sebelum membuka feature flag.
6. Jangan mengaktifkan feature flag atau mengklaim SSO/sinkronisasi live sebelum seluruh gerbang tersebut lulus.


## Pemeriksaan ulang alias Production — 25 Desember 2026
- Pemeriksaan Vercel terbaru mengonfirmasi alias `https://grisan.vercel.app` berada pada deployment Production READY `dpl_7A5SFQmXNjLqFLUDg9V2o6HtWf6H`, source branch `main`, commit `3b35d7f6a7d873627f13c4d81ab916aeb4cc9d15`.
- Deployment ini berada setelah merge PR #20 dan memuat route integrasi pada main; status READY/alias terpasang bukan pengganti pengujian HTTP autentikasi.
- HTTP 401/200 dan sinkronisasi Grisan masih belum diverifikasi. Secret token belum dikonfirmasi terpasang. Jangan menandai integrasi live sebelum tiga uji HTTP dan sinkronisasi manual berhasil.
undefined