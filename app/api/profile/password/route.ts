import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceRoleClient } from '@/lib/supabase/service-role'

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

// Password mandiri hanya boleh diubah oleh sesi pemilik akun sendiri.
export async function POST(request: Request) {
  try {
    const originError = rejectCrossOriginMutation(request)
    if (originError) return originError

    const body = await request.json()
    const password =
      typeof body.password === 'string' ? body.password.trim() : ''

    if (password.length < 6) {
      return NextResponse.json(
        { error: 'Password baru minimal 6 karakter.' },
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
      console.error('Profile password target lookup failed:', profileLookupError)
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

    const { error: passwordError } = await supabase.auth.updateUser({
      password,
    })

    if (passwordError) {
      return NextResponse.json(
        { error: `Gagal mengubah password login: ${passwordError.message}` },
        { status: 400 }
      )
    }

    const { data: updatedProfile, error: profileUpdateError } = await adminClient
      .from('profiles')
      .update({ plain_password: password })
      .eq('id', user.id)
      .select('id')
      .maybeSingle()

    if (profileUpdateError || !updatedProfile) {
      console.error('Password changed but profile credential sync failed:', profileUpdateError)
      return NextResponse.json(
        {
          error:
            'Password login berhasil diubah, tetapi sinkronisasi kartu siswa belum berhasil. Silakan simpan ulang password yang sama agar kartu siswa ikut diperbarui.',
          partial: true,
        },
        { status: 503 }
      )
    }

    return NextResponse.json({ message: 'Password login dan kartu siswa berhasil diperbarui.' })
  } catch (error) {
    console.error('Profile password update failed:', error)
    return NextResponse.json(
      { error: 'Terjadi kesalahan server saat mengubah password.' },
      { status: 500 }
    )
  }
}
