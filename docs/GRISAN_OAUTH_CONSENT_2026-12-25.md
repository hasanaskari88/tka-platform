# Persetujuan OAuth Grisan — sisi TKA

Status: UI consent telah disiapkan dalam kode; OAuth Server belum diaktifkan dan OAuth client belum didaftarkan pada project Supabase TKA.

## Route
- Halaman consent: `/oauth/consent`.
- Menggunakan Supabase Auth OAuth Server SDK: `getAuthorizationDetails`, `approveAuthorization`, dan `denyAuthorization`.
- Jika pengguna belum login, halaman mengarahkan ke login TKA dengan return path yang dipertahankan.
- Login TKA hanya menerima redirect internal same-origin; perilaku login biasa tetap kembali ke beranda.
- Menampilkan nama aplikasi, redirect URI, dan scopes yang diminta sebelum pengguna memilih Izinkan/Tolak.

## Aktivasi yang belum dilakukan
1. Aktifkan Authentication → OAuth Server di project Supabase TKA.
2. Set authorization path `/oauth/consent`.
3. Pastikan JWT signing key asimetris tersedia untuk OIDC ID token.
4. Daftarkan Grisan sebagai OAuth client dengan redirect URI exact-match dan dynamic registration tetap nonaktif.
5. Uji authorization code + PKCE, consent allow/deny, state/nonce, token invalid/expired, dan lintas perangkat.

Tidak ada password, client secret, atau access token yang ditambahkan ke source code. Halaman consent belum dapat digunakan sampai OAuth Server diaktifkan.

## Status kode — 25 Desember 2026
- PR #19 merged ke `main`; merge commit `7144a0fa69c82bcc57a98e29b61580faf8f919b8`.
- CI run `51717518848` SUCCESS: contract test, TypeScript penuh, ESLint untuk login/consent/integrasi, dan source archive.
- Artifact `17822140724`; SHA-256 `344669bec8a783575933d6fe5b62c5fb9e2a6eaafb62579ce099a540ec80026b`; retensi sampai 25 Maret 2027.
- Belum live: project Vercel TKA tidak terhubung ke akun deployment yang tersedia; OAuth Server Supabase TKA belum diaktifkan; client Grisan dan signing key asimetris belum dikonfigurasi.
