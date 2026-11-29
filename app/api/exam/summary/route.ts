import { connection, NextResponse } from 'next/server'
import { createClient as createServerSupabaseClient } from '@/lib/supabase/server'
import { createClient as createSupabaseClient } from '@supabase/supabase-js'

const normalize = (value: unknown) => String(value ?? '').trim().toLowerCase()
const isEmptyAnswer = (value: any) =>
  value === undefined || value === null || value === '' ||
  (Array.isArray(value) && value.length === 0) ||
  (typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === 0)

function parseArray(value: any): string[] {
  if (Array.isArray(value)) return [...new Set(value.map(normalize).filter(Boolean))]
  if (typeof value !== 'string' || !value.trim()) return []
  try {
    const parsed = JSON.parse(value)
    if (Array.isArray(parsed)) return [...new Set(parsed.map(normalize).filter(Boolean))]
  } catch {}
  return [normalize(value)]
}

function parseObject(value: any): Record<string, any> {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value)
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
    } catch {}
  }
  return {}
}

function evaluate(question: any, answer: any, teacherScore: number | null) {
  const type = question.question_type || 'multiple_choice'
  const max = Number(question.max_score) || 1
  if (type === 'essay' || type === 'uraian') {
    const text = typeof answer === 'string' ? answer.replace(/<br\\s*\\/?\\s*>/gi, ' ').replace(/<\\/p\\s*>/gi, ' ').replace(/<[^>]*>/g, ' ').replace(/&nbsp;|&#160;|&#xA0;/gi, ' ').replace(/[\\u00a0\\u200b-\\u200d\\uFEFF]/gi, ' ').trim() : String(answer ?? '').trim()
    if (teacherScore !== null) {
      const points = Math.max(0, Math.min(max, teacherScore))
      return { isCorrect: points > 0, isUnanswered: false, isPending: false, isGraded: true, ratio: max > 0 ? points / max : 0, points }
    }
    return { isCorrect: false, isUnanswered: !text, isPending: !!text, isGraded: false, ratio: 0, points: 0 }
  }
  if (isEmptyAnswer(answer)) return { isCorrect: false, isUnanswered: true, ratio: 0, points: 0 }

  const key = question.private_answer_key || {}
  if (type === 'multiple_choice') {
    const correct = normalize(key.correct_option ?? key.correct_answer)
    const right = !!correct && normalize(answer) === correct
    return { isCorrect: right, isUnanswered: false, ratio: right ? 1 : 0, points: right ? max : 0 }
  }
  if (type === 'complex_multiple_choice') {
    const correct = parseArray(key.correct_answers ?? key.correct_option ?? key.correct_answer)
    const selected = parseArray(answer)
    if (!correct.length) return { isCorrect: false, isUnanswered: false, ratio: 0, points: 0 }
    const right = correct.length === selected.length && correct.every((v) => selected.includes(v))
    const hits = selected.filter((v) => correct.includes(v)).length
    const misses = selected.filter((v) => !correct.includes(v)).length
    const ratio = Math.min(1, Math.max(0, hits - misses) / correct.length)
    return { isCorrect: right, isUnanswered: false, ratio, points: ratio * max }
  }
  if (type === 'true_false_matrix') {
    const correct = parseObject(key.correct_answers)
    const selected = parseObject(answer)
    const ids = Object.keys(correct)
    if (!ids.length) return { isCorrect: false, isUnanswered: false, ratio: 0, points: 0 }
    let hits = 0
    let answered = 0
    for (const id of ids) {
      if (normalize(selected[id])) answered++
      if (normalize(selected[id]) && normalize(selected[id]) === normalize(correct[id])) hits++
    }
    const ratio = hits / ids.length
    return { isCorrect: hits === ids.length, isUnanswered: answered === 0, ratio, points: ratio * max }
  }
  return { isCorrect: false, isUnanswered: false, ratio: 0, points: 0 }
}

export async function GET(request: Request) {
  await connection()
  try {
    const url = new URL(request.url)
    const sessionId = url.searchParams.get('session_id') || ''
    const examId = url.searchParams.get('exam_id') || ''
    if (!/^[0-9a-f-]{36}$/i.test(sessionId) || !/^[0-9a-f-]{36}$/i.test(examId)) {
      return NextResponse.json({ error: 'Identitas sesi hasil tidak valid.' }, { status: 400 })
    }

    const sessionClient = await createServerSupabaseClient()
    const { data: { user }, error: authError } = await sessionClient.auth.getUser()
    if (authError || !user) return NextResponse.json({ error: 'Silakan login kembali.' }, { status: 401 })

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
    if (!supabaseUrl || !serviceRoleKey) {
      return NextResponse.json({ error: 'Layanan ringkasan belum dikonfigurasi.' }, { status: 503 })
    }

    const admin = createSupabaseClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })
    const { data, error } = await admin.rpc('get_exam_summary_payload', {
      p_session_id: sessionId,
      p_exam_id: examId,
      p_user_id: user.id,
    })
    if (error || !data) {
      console.error('Secure exam summary lookup failed:', error)
      return NextResponse.json({ error: 'Sesi hasil tidak ditemukan, belum selesai, atau bukan milik akun ini.' }, { status: 404 })
    }

    const exam = data.exam || {}
    const answers = Array.isArray(data.answers) ? data.answers : []
    const answerMap: Record<string, any> = {}
    const teacherScores: Record<string, number | null> = {}
    for (const row of answers) {
      let value = row.user_answer !== undefined && row.user_answer !== null ? row.user_answer : row.selected_option
      if (typeof value === 'string') {
        try { const parsed = JSON.parse(value); if (parsed !== null) value = parsed } catch {}
      }
      answerMap[row.question_id] = value
      const rawScore = row.teacher_score
      if (rawScore !== null && rawScore !== undefined) {
        const q = (data.questions || []).find((item: any) => item.id === row.question_id)
        const max = Number(q?.max_score) || 1
        const manual = Math.max(0, Number(rawScore) || 0)
        const bonus = Math.max(0, Number(row.teacher_bonus) || 0)
        teacherScores[row.question_id] = Math.min(max, manual + Math.min(max, bonus))
      } else {
        teacherScores[row.question_id] = null
      }
    }

    const revealKeys = exam.show_results !== false && exam.show_explanations !== false
    const questions = (Array.isArray(data.questions) ? data.questions : []).map((question: any) => {
      const key = question.private_answer_key || {}
      const { private_answer_key: _privateKey, correct_option: _correctOption, correct_answer: _correctAnswer, correct_answers: _correctAnswers, explanation: _explanation, pembahasan: _pembahasan, ...safeQuestion } = question
      const result = exam.show_results === false
        ? null
        : evaluate(question, answerMap[question.id], teacherScores[question.id] ?? null)
      return {
        ...safeQuestion,
        ...(revealKeys ? {
          correct_option: key.correct_option ?? null,
          correct_answer: key.correct_answer ?? null,
          correct_answers: key.correct_answers ?? null,
          explanation: key.explanation ?? null,
        } : {}),
        ...(result ? { server_review_result: result } : {}),
      }
    })

    return NextResponse.json({
      exam,
      session: data.session,
      questions,
      answers: answerMap,
      teacherScores,
    }, { headers: { 'Cache-Control': 'no-store, max-age=0, private' } })
  } catch (error) {
    console.error('Secure exam summary endpoint failed:', error)
    return NextResponse.json({ error: 'Ringkasan ujian gagal dimuat.' }, { status: 500 })
  }
}
