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

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const LEARNING_ACTIVITIES = ['FLASHCARD', 'MAZE_GAME', 'MAZE_GAME_V2']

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
    const examId = typeof body.examId === 'string' ? body.examId : ''
    const questionIds = body.questionIds

    if (!UUID_PATTERN.test(examId)) {
      return NextResponse.json({ error: 'Paket latihan tidak valid.' }, { status: 400 })
    }
    if (
      questionIds !== undefined &&
      (!Array.isArray(questionIds) ||
        questionIds.length < 1 ||
        questionIds.length > 500 ||
        questionIds.some((id: unknown) => typeof id !== 'string' || !UUID_PATTERN.test(id)))
    ) {
      return NextResponse.json({ error: 'Daftar soal latihan tidak valid.' }, { status: 400 })
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
    if (!supabaseUrl || !serviceRoleKey) {
      return NextResponse.json({ error: 'Layanan materi latihan belum dikonfigurasi.' }, { status: 503 })
    }

    const admin = createSupabaseClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })

    const { data: exam, error: examError } = await admin
      .from('exams')
      .select('id, activity_type, target_mode, show_results')
      .eq('id', examId)
      .maybeSingle()

    if (examError || !exam) {
      return NextResponse.json({ error: 'Paket latihan tidak ditemukan.' }, { status: 404 })
    }
    const isLearningActivity = LEARNING_ACTIVITIES.includes(String(exam.activity_type))
    if (exam.target_mode === 'EXAM_ONLY' || exam.show_results === false) {
      return NextResponse.json({ error: 'Materi ini tidak tersedia pada mode latihan.' }, { status: 403 })
    }

    // Kunci hanya dikirim untuk sesi Latihan yang sudah login, bukan untuk halaman CBT.
    const columns = isLearningActivity
      ? 'id, exam_id, question_text, image_url, explanation, difficulty, created_at, question_type, target_x, target_y, maze_width, maze_height, start_x, start_y, obstacles, answer_mode, sort_order'
      : 'id, exam_id, question_text, image_url, options, difficulty, created_at, question_type, max_score, indicator, cognitive_level, explanation, sort_order, correct_option, correct_answer, correct_answers'
    // Gunakan sesi pengguna untuk menjaga aturan akses soal yang sudah berlaku.
    const questionClient = isLearningActivity ? admin : sessionClient
    let query = questionClient
      .from('questions')
      .select(columns)
      .eq('exam_id', examId)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true })

    if (questionIds) query = query.in('id', [...new Set(questionIds)])
    if (exam.activity_type === 'FLASHCARD') {
      query = query.eq('question_type', 'flashcard')
    } else if (exam.activity_type === 'MAZE_GAME_V2') {
      query = query.eq('question_type', 'maze_game_v2')
    } else if (exam.activity_type === 'MAZE_GAME') {
      query = query.eq('question_type', 'maze_game')
    } else {
      query = query.or('question_type.is.null,question_type.in.(multiple_choice,complex_multiple_choice,true_false_matrix)')
    }

    const { data: questions, error: questionError } = await query
    if (questionError) {
      console.error('Practice learning content query failed:', questionError)
      return NextResponse.json({ error: 'Materi latihan gagal dimuat.' }, { status: 500 })
    }

    return NextResponse.json(
      { questions: questions || [] },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    )
  } catch (error) {
    console.error('Practice learning content endpoint failed:', error)
    return NextResponse.json({ error: 'Materi latihan gagal dimuat.' }, { status: 500 })
  }
}
