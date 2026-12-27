import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceRoleClient } from '@/lib/supabase/service-role'
import { syncUsernameAndEmail } from '@/lib/server/username-sync'

const USERNAME_PATTERN = /^[a-z0-9._-]{2,40}$/

function rejectCrossOriginMutation(request: Request) {
  const origin = request.headers.get('origin')

  if (!origin || origin !== new URL(request.url).origin) {
    return NextResponse.json(
      { error: 'Permintaan lintas situs ditolak.' },
      { status: 403 }
    )
  }

  return null
}

// Username login memakai email internal: <username>@grisan.com.
// Perubahan username harus memperbarui Auth dan profiles sebagai satu alur.
export async function POST(request: Request) {
  try {
    const originError = rejectCrossOriginMutation(request)
    if (originError) return originError

    const body = await request.json()
    const username =
      typeof body.username === 'string'
        ? body.username.trim().toLowerCase().replace(/\s+/g, '')
        : ''

    if (!USERNAME_PATTERN.test(username)) {
      return NextResponse.json(
        { error: 'Username 2–40 karakter: huruf kecil, angka, titik, garis bawah, atau tanda hubung.' },
        { status: 400 }
      )
    }

    const supabase = await createClient()
    const {
      data: { user },
      error: authLookupError,
    } = await supabase.auth.getUser()

    if (authLookupError || !user) {
      return NextResponse.json(
        { error: 'Sesi login tidak valid. Silakan login kembali.' },
        { status: 401 }
      )
    }

    const adminClient = await createServiceRoleClient()
    const { data: profile, error: profileLookupError } = await adminClient
      .from('profiles')
      .select('id')
      .eq('id', user.id)
      .maybeSingle()

    if (profileLookupError) {
      console.error('Username profile lookup failed:', profileLookupError)
      return NextResponse.json(
        { error: 'Profil akun belum dapat diverifikasi. Silakan coba kembali.' },
        { status: 503 }
      )
    }

    if (!profile) {
      return NextResponse.json(
        { error: 'Data profil akun tidak ditemukan.' },
        { status: 404 }
      )
    }

    const { data: usernameOwner, error: usernameLookupError } = await adminClient
      .from('profiles')
      .select('id')
      .eq('username', username)
      .neq('id', user.id)
      .maybeSingle()

    if (usernameLookupError) {
      console.error('Username availability lookup failed:', usernameLookupError)
      return NextResponse.json(
        { error: 'Ketersediaan username belum dapat diperiksa. Silakan coba kembali.' },
        { status: 503 }
      )
    }

    if (usernameOwner) {
      return NextResponse.json(
        { error: 'Username sudah digunakan akun lain.' },
        { status: 409 }
      )
    }

    const targetEmail = `${username}@grisan.com`
    const syncResult = await syncUsernameAndEmail({
      currentEmail: user.email || null,
      targetEmail,
      updateAuthEmail: (email) =>
        adminClient.auth.admin.updateUserById(user.id, {
          email,
          email_confirm: true,
        }),
      updateProfileUsername: async () => {
        const { data, error } = await adminClient
          .from('profiles')
          .update({ username })
          .eq('id', user.id)
          .select('id')
          .maybeSingle()
        return { error, updated: Boolean(data) }
      },
    })

    if (syncResult.stage === 'auth_failed') {
      console.error('Username Auth email update failed:', syncResult.error)
      return NextResponse.json(
        { error: 'Username tidak dapat diperbarui. Username mungkin sudah dipakai akun lain.' },
        { status: 409 }
      )
    }

    if (syncResult.stage === 'profile_partial') {
      console.error('Auth email changed but profile username sync failed:', syncResult.error)
      return NextResponse.json(
        {
          error: 'Email login sudah disesuaikan, tetapi username pada profil belum tersinkron. Simpan ulang username yang sama untuk menyelesaikan sinkronisasi.',
          partial: true,
        },
        { status: 503 }
      )
    }

    return NextResponse.json({ message: 'Username dan login berhasil disinkronkan.' })
  } catch (error) {
    console.error('Profile username update failed:', error)
    return NextResponse.json(
      { error: 'Terjadi kesalahan server saat mengubah username.' },
      { status: 500 }
    )
  }
}
