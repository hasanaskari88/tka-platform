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

    const body = await request.json().catch(() => ({}))
    const attemptId = typeof body.attemptId === 'string' ? body.attemptId : ''
    const questionId = typeof body.questionId === 'string' ? body.questionId : ''
    const action = body.action === 'skip' ? 'skip' : 'answer'

    if (!/^[0-9a-f-]{36}$/i.test(attemptId) || !/^[0-9a-f-]{36}$/i.test(questionId)) {
      return NextResponse.json({ error: 'Sesi atau soal latihan tidak valid.' }, { status: 400 })
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
    if (!supabaseUrl || !serviceRoleKey) {
      return NextResponse.json({ error: 'Layanan pemeriksaan latihan belum dikonfigurasi.' }, { status: 503 })
    }

    const admin = createSupabaseClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })
    const { data, error } = await admin.rpc('check_practice_answer_server', {
      p_attempt_id: attemptId,
      p_question_id: questionId,
      p_user_id: user.id,
      p_user_answer: action === 'skip' ? null : (body.answer ?? null),
      p_action: action,
    })

    if (error) {
      console.error('Practice answer check failed:', error)
      const message = error.message || ''
      const status = /tidak ditemukan|tidak aktif|tidak termasuk/i.test(message) ? 409 : 400
      return NextResponse.json({
        error: status === 409
          ? 'Sesi latihan tidak aktif atau soal tidak sesuai dengan sesi.'
          : message || 'Jawaban belum berhasil diperiksa. Silakan coba lagi.',
      }, { status })
    }

    let responseData: any = data
    if (action === 'answer' && data && (data.is_correct !== undefined || data.already_answered)) {
      const { data: feedback, error: feedbackError } = await admin.rpc('get_practice_answer_feedback', {
        p_attempt_id: attemptId,
        p_question_id: questionId,
        p_user_id: user.id,
      })
      if (feedbackError) {
        console.error('Practice feedback lookup failed:', feedbackError)
      } else if (feedback && typeof feedback === 'object') {
        responseData = { ...data, ...feedback }
      }
    }

    return NextResponse.json(responseData, {
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    })
  } catch (error) {
    console.error('Practice answer endpoint failed:', error)
    return NextResponse.json(
      { error: 'Jawaban belum berhasil diperiksa. Silakan coba lagi.' },
      { status: 500 }
    )
  }
}
