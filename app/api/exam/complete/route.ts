import { NextResponse } from 'next/server'
import { createClient as createServerSupabaseClient } from '@/lib/supabase/server'
import { createClient as createSupabaseClient } from '@supabase/supabase-js'

function rejectCrossOriginMutation(request: Request) {
  const origin = request.headers.get('origin')
  if (!origin || origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: 'Permintaan lintas situs ditolak.' }, { status: 403 })
  }
  return null
}

export async function POST(request: Request) {
  try {
    const originError = rejectCrossOriginMutation(request)
    if (originError) return originError

    const sessionClient = await createServerSupabaseClient()
    const { data: { user }, error: authError } = await sessionClient.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Silakan login kembali.' }, { status: 401 })
    }

    const body = await request.json()
    const sessionId = typeof body.sessionId === 'string' ? body.sessionId : ''
    if (!/^[0-9a-f-]{36}$/i.test(sessionId)) {
      return NextResponse.json({ error: 'Sesi ujian tidak valid.' }, { status: 400 })
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
    if (!url || !serviceRoleKey) {
      return NextResponse.json({ error: 'Layanan penilaian belum dikonfigurasi.' }, { status: 503 })
    }

    const adminClient = createSupabaseClient(url, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })

    // Verifikasi kepemilikan dilakukan dari sesi login, bukan dari data yang dikirim browser.
    const { data: session, error: sessionError } = await adminClient
      .from('exam_sessions')
      .select('id, exam_id, user_id, status')
      .eq('id', sessionId)
      .eq('user_id', user.id)
      .maybeSingle()

    if (sessionError) throw sessionError
    if (!session) {
      return NextResponse.json({ error: 'Sesi ujian tidak ditemukan.' }, { status: 404 })
    }

    const { data, error } = await adminClient.rpc('complete_exam_session_server', {
      p_session_id: session.id,
    })

    if (error) {
      console.error('Server-side CBT completion failed:', error)
      const status = error.code === '55000' ? 409 : 500
      return NextResponse.json(
        { error: status === 409 ? 'Sesi ujian tidak lagi dapat dikumpulkan.' : 'Penilaian server belum berhasil. Jawaban tetap tersimpan; silakan coba kembali.' },
        { status }
      )
    }

    return NextResponse.json(data, {
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    })
  } catch (error) {
    console.error('CBT completion endpoint failed:', error)
    return NextResponse.json(
      { error: 'Ujian belum dapat diselesaikan. Jawaban yang tersimpan tidak dihapus.' },
      { status: 500 }
    )
  }
}
