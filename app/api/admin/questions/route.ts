import { connection, NextResponse } from 'next/server'
import { requireTrustedAdmin } from '@/lib/supabase/trusted-admin'

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const WRITABLE_FIELDS = new Set([
  'question_text', 'image_url', 'options', 'correct_option', 'explanation',
  'difficulty', 'question_type', 'max_score', 'correct_answers', 'indicator',
  'cognitive_level', 'target_x', 'target_y', 'maze_width', 'maze_height',
  'start_x', 'start_y', 'obstacles', 'answer_mode', 'correct_answer',
  'sort_order', 'review_status',
])

function jsonError(message: string, status = 400) {
  return NextResponse.json({ error: message }, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  })
}

function sanitizeQuestion(input: unknown) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('Data soal tidak valid.')
  }
  const source = input as Record<string, unknown>
  const output: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(source)) {
    if (key === 'exam_id') continue
    if (!WRITABLE_FIELDS.has(key)) {
      throw new Error(`Kolom soal tidak diizinkan: ${key}`)
    }
    output[key] = value
  }
  if ('question_text' in output && typeof output.question_text !== 'string') {
    throw new Error('Teks soal harus berupa teks.')
  }
  if ('options' in output && !Array.isArray(output.options)) {
    throw new Error('Pilihan/pernyataan soal harus berupa array.')
  }
  if ('correct_answers' in output && output.correct_answers !== null &&
      !Array.isArray(output.correct_answers) &&
      (typeof output.correct_answers !== 'object')) {
    throw new Error('Format kunci jawaban tidak valid.')
  }
  return output
}

export async function POST(request: Request) {
  await connection()
  try {
    const auth = await requireTrustedAdmin()
    if (!auth.authorized) return jsonError(auth.error, auth.status)

    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return jsonError('Permintaan tidak valid.')
    }

    const action = body.action
    const examId = typeof body.examId === 'string' ? body.examId : ''
    if (examId && !UUID_PATTERN.test(examId)) return jsonError('ID paket soal tidak valid.')

    if (action === 'insert') {
      if (!examId) return jsonError('ID paket soal wajib diisi.')
      if (!Array.isArray(body.questions) || body.questions.length < 1 || body.questions.length > 1000) {
        return jsonError('Jumlah soal harus antara 1 sampai 1.000.')
      }
      const { data: exam, error: examError } = await auth.adminClient
        .from('exams').select('id').eq('id', examId).maybeSingle()
      if (examError) throw examError
      if (!exam) return jsonError('Paket soal tujuan tidak ditemukan.', 404)

      const rows = body.questions.map((item: unknown) => ({
        ...sanitizeQuestion(item),
        exam_id: examId,
      }))
      const { data, error } = await auth.adminClient
        .from('questions').insert(rows).select('id')
      if (error) throw error
      return NextResponse.json({ success: true, inserted: data?.length || 0, ids: data?.map((row: {id:string}) => row.id) || [] }, {
        headers: { 'Cache-Control': 'no-store' },
      })
    }

    if (action === 'update') {
      const questionId = typeof body.questionId === 'string' ? body.questionId : ''
      if (!UUID_PATTERN.test(questionId)) return jsonError('ID soal tidak valid.')
      const patch = sanitizeQuestion(body.patch)
      if (Object.keys(patch).length === 0) return jsonError('Tidak ada perubahan yang dikirim.')
      let query = auth.adminClient.from('questions').update(patch).eq('id', questionId)
      if (examId) query = query.eq('exam_id', examId)
      const { data, error } = await query.select('id').maybeSingle()
      if (error) throw error
      if (!data) return jsonError('Soal tidak ditemukan pada paket yang dimaksud.', 404)
      return NextResponse.json({ success: true, id: data.id }, {
        headers: { 'Cache-Control': 'no-store' },
      })
    }

    if (action === 'delete') {
      const ids = Array.isArray(body.questionIds) ? body.questionIds : []
      const deleteExam = body.deleteExam === true
      if (deleteExam) {
        if (!examId) return jsonError('ID paket wajib diisi untuk menghapus seluruh soal.')
        const { data, error } = await auth.adminClient.from('questions').delete().eq('exam_id', examId).select('id')
        if (error) throw error
        return NextResponse.json({ success: true, deleted: data?.length || 0 }, {
          headers: { 'Cache-Control': 'no-store' },
        })
      }
      if (ids.length < 1 || ids.length > 1000 || ids.some((id: unknown) => typeof id !== 'string' || !UUID_PATTERN.test(id))) {
        return jsonError('Daftar ID soal tidak valid.')
      }
      let query = auth.adminClient.from('questions').delete().in('id', ids)
      if (examId) query = query.eq('exam_id', examId)
      const { data, error } = await query.select('id')
      if (error) throw error
      return NextResponse.json({ success: true, deleted: data?.length || 0 }, {
        headers: { 'Cache-Control': 'no-store' },
      })
    }

    return jsonError('Jenis operasi soal tidak dikenal.')
  } catch (error) {
    console.error('[Admin question mutation] Gagal:', error)
    return jsonError('Perubahan soal gagal diproses oleh server.', 500)
  }
}
