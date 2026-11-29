import { connection, NextResponse } from 'next/server'
import { requireTrustedAdmin } from '@/lib/supabase/trusted-admin'

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export async function GET(request: Request) {
  await connection()
  try {
    const auth = await requireTrustedAdmin()
    if (!auth.authorized) {
      return NextResponse.json(
        { error: auth.error },
        { status: auth.status, headers: { 'Cache-Control': 'no-store' } }
      )
    }

    const excludeExamId = new URL(request.url).searchParams.get('excludeExamId') || ''
    if (!UUID_PATTERN.test(excludeExamId)) {
      return NextResponse.json(
        { error: 'ID ujian tidak valid.' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      )
    }

    const { data, error } = await auth.adminClient.rpc(
      'get_admin_practice_question_bank',
      { p_exclude_exam_id: excludeExamId, p_limit: 150 }
    )

    if (error) {
      console.error('[Admin practice question bank] RPC gagal:', error)
      return NextResponse.json(
        { error: 'Bank soal gagal dimuat dari server.' },
        { status: 500, headers: { 'Cache-Control': 'no-store' } }
      )
    }

    return NextResponse.json(
      { questions: Array.isArray(data) ? data : [] },
      { headers: { 'Cache-Control': 'no-store, private' } }
    )
  } catch (error) {
    console.error('[Admin practice question bank] Gagal:', error)
    return NextResponse.json(
      { error: 'Terjadi kesalahan saat memuat bank soal.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    )
  }
}
