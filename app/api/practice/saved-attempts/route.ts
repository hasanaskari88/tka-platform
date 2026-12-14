import { NextResponse } from 'next/server'
import { createClient as createServerSupabaseClient } from '@/lib/supabase/server'
import { createServiceRoleClient } from '@/lib/supabase/service-role'

function rejectCrossOriginMutation(request: Request) {
  const origin = request.headers.get('origin')
  if (!origin || origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: 'Permintaan lintas situs ditolak.' }, { status: 403 })
  }
  return null
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function POST(request: Request) {
  try {
    const originError = rejectCrossOriginMutation(request)
    if (originError) return originError

    const sessionClient = await createServerSupabaseClient()
    const { data: { user }, error: authError } = await sessionClient.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Silakan login kembali.' }, { status: 401 })
    }

    const body = await request.json().catch(() => ({}))
    const attemptIds = Array.isArray(body.attemptIds) ? body.attemptIds : []
    if (attemptIds.length < 1 || attemptIds.length > 1000 ||
      attemptIds.some((id: unknown) => typeof id !== 'string' || !UUID_PATTERN.test(id))) {
      return NextResponse.json({ error: 'Daftar latihan yang akan dihapus tidak valid.' }, { status: 400 })
    }

        const admin = await createServiceRoleClient()

    // Hanya sesi latihan aktif milik pengguna yang sedang login yang dapat dihapus.
    const { data: attempts, error: lookupError } = await admin
      .from('practice_attempts')
      .select('id')
      .eq('user_id', user.id)
      .eq('status', 'in_progress')
      .in('id', [...new Set(attemptIds)])

    if (lookupError) {
      console.error('Saved Practice attempts lookup failed:', lookupError)
      return NextResponse.json({ error: 'Daftar latihan gagal diperiksa.' }, { status: 500 })
    }

    const ownedIds = (attempts || []).map((attempt: any) => attempt.id)
    if (ownedIds.length === 0) {
      return NextResponse.json({ deleted: 0 })
    }

    // Hapus jawaban lebih dahulu agar tidak bergantung pada aturan cascade foreign key.
    const { error: answersError } = await admin
      .from('practice_attempt_answers')
      .delete()
      .in('attempt_id', ownedIds)

    if (answersError) {
      console.error('Saved Practice answers deletion failed:', answersError)
      return NextResponse.json({ error: 'Jawaban latihan belum dapat dihapus.' }, { status: 500 })
    }

    const { error: attemptsError } = await admin
      .from('practice_attempts')
      .delete()
      .eq('user_id', user.id)
      .eq('status', 'in_progress')
      .in('id', ownedIds)

    if (attemptsError) {
      console.error('Saved Practice attempts deletion failed:', attemptsError)
      return NextResponse.json({ error: 'Latihan tersimpan belum dapat dihapus.' }, { status: 500 })
    }

    return NextResponse.json({ deleted: ownedIds.length })
  } catch (error) {
    console.error('Saved Practice attempts endpoint failed:', error)
    return NextResponse.json({ error: 'Latihan tersimpan gagal dihapus.' }, { status: 500 })
  }
}
