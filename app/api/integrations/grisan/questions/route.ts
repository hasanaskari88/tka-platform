import { timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { createServiceRoleClient } from '@/lib/supabase/service-role'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function isAuthorized(request: Request) {
  const configured = process.env.GRISAN_QUESTION_SYNC_TOKEN
  const authorization = request.headers.get('authorization') || ''
  const supplied = authorization.replace(/^Bearer\\s+/i, '').trim()
  if (!configured || !supplied) return false
  const expectedBytes = Buffer.from(configured)
  const suppliedBytes = Buffer.from(supplied)
  return expectedBytes.length === suppliedBytes.length && timingSafeEqual(expectedBytes, suppliedBytes)
}

export async function GET(request: Request) {
  if (!process.env.GRISAN_QUESTION_SYNC_TOKEN) {
    return NextResponse.json(
      { error: 'Integrasi Grisan belum dikonfigurasi.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    )
  }
  if (!isAuthorized(request)) {
    return NextResponse.json(
      { error: 'Akses integrasi tidak sah.' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } },
    )
  }

  try {
    // Always read Production explicitly; never accept a client-selected DB target.
    const admin = await createServiceRoleClient('prod')
    const { data: exams, error: examError } = await admin
      .from('exams')
      .select('id,title,subtest,description,activity_type,target_mode,show_results,is_published,created_at')
      .eq('is_published', true)
      .order('created_at', { ascending: false })
      .limit(100)

    if (examError) {
      console.error('[Grisan question sync] Published package lookup failed:', examError)
      return NextResponse.json(
        { error: 'Paket soal terbit gagal dibaca.' },
        { status: 502, headers: { 'Cache-Control': 'no-store' } },
      )
    }

    const packages = []
    let totalQuestions = 0

    for (const exam of exams || []) {
      const { data: questions, error: questionError } = await admin.rpc(
        'get_admin_exam_questions',
        { p_exam_id: exam.id },
      )

      // Fail the whole snapshot if private answer-key coverage is incomplete.
      if (questionError || !Array.isArray(questions)) {
        console.error('[Grisan question sync] Question snapshot failed:', {
          examId: exam.id,
          code: questionError?.code,
        })
        return NextResponse.json(
          { error: 'Snapshot soal tidak lengkap. Tidak ada data parsial yang dikirim.' },
          { status: 502, headers: { 'Cache-Control': 'no-store' } },
        )
      }

      totalQuestions += questions.length
      packages.push({
        id: exam.id,
        title: exam.title,
        subtest: exam.subtest,
        description: exam.description,
        activity_type: exam.activity_type,
        target_mode: exam.target_mode,
        show_results: exam.show_results,
        published_at: exam.created_at,
        questions,
      })
    }

    return NextResponse.json(
      {
        source: 'tka-platform',
        generated_at: new Date().toISOString(),
        package_count: packages.length,
        question_count: totalQuestions,
        packages,
      },
      {
        headers: {
          'Cache-Control': 'no-store, private',
          'Content-Type': 'application/json; charset=utf-8',
        },
      },
    )
  } catch (error) {
    console.error('[Grisan question sync] Unexpected failure:', error)
    return NextResponse.json(
      { error: 'Sinkronisasi soal gagal diproses.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    )
  }
}
