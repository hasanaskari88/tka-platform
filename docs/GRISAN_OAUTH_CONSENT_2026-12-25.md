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
