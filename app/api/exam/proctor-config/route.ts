import { NextResponse, connection } from 'next/server'
import { createClient as createServerSupabaseClient } from '@/lib/supabase/server'
import { createClient as createSupabaseAdminClient } from '@supabase/supabase-js'


const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export async function GET(request: Request) {
  // Prevent Cache Components from prerendering this authenticated, cookie-dependent endpoint.
  await connection()
  try {
    const sessionClient = await createServerSupabaseClient()
    const { data: { user }, error: authError } = await sessionClient.auth.getUser()
    if (authError || !user) return NextResponse.json({ error: 'Sesi login tidak valid.' }, { status: 401 })

    const params = new URL(request.url).searchParams
    const sessionId = params.get('sessionId') || ''
    const afterVersion = Math.max(0, Number.parseInt(params.get('afterVersion') || '0', 10) || 0)
    if (!UUID_PATTERN.test(sessionId)) return NextResponse.json({ error: 'ID sesi tidak valid.' }, { status: 400 })

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
    if (!url || !serviceKey) return NextResponse.json({ error: 'Layanan pengawasan belum dikonfigurasi.' }, { status: 503 })

    const adminClient = createSupabaseAdminClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })
    const { data: session, error: sessionError } = await adminClient
      .from('exam_sessions')
      .select('id, exam_id, user_id, status, paused_duration_seconds, proctor_auto_paused, proctor_auto_pause_until')
      .eq('id', sessionId)
      .eq('user_id', user.id)
      .maybeSingle()

    if (sessionError || !session || !['ongoing', 'paused'].includes(session.status)) {
      return NextResponse.json({ error: 'Sesi ujian aktif tidak ditemukan.' }, { status: 404 })
    }

    let sessionStatus = session.status
    let pauseUntil: string | null = session.proctor_auto_pause_until || null
    let pausedDurationSeconds = Number(session.paused_duration_seconds) || 0
    if (session.status === 'paused' && session.proctor_auto_paused && session.proctor_auto_pause_until) {
      const { data: resumeResult, error: resumeError } = await adminClient.rpc('resume_expired_exam_proctor_pause', {
        p_session_id: sessionId,
        p_user_id: user.id,
      })
      if (resumeError) {
        console.error('Pemeriksaan akhir jeda otomatis gagal:', resumeError)
        return NextResponse.json({ error: 'Status jeda otomatis belum dapat diperiksa.' }, { status: 503 })
      }
      if (resumeResult?.resumed === true) {
        sessionStatus = 'ongoing'
        pauseUntil = null
        pausedDurationSeconds = Number(resumeResult.paused_duration_seconds) || pausedDurationSeconds
      } else {
        sessionStatus = resumeResult?.status || session.status
        pauseUntil = resumeResult?.pause_until || pauseUntil
        if (Number.isFinite(Number(resumeResult?.paused_duration_seconds))) pausedDurationSeconds = Number(resumeResult.paused_duration_seconds)
      }
    }

    const { data: exam, error: examError } = await adminClient
      .from('exams')
      .select('proctor_enabled, proctor_require_fullscreen, proctor_max_violations, proctor_scope, proctor_violation_action, proctor_settings_version')
      .eq('id', session.exam_id)
      .single()
    if (examError || !exam) return NextResponse.json({ error: 'Konfigurasi ujian tidak ditemukan.' }, { status: 503 })

    const version = Math.max(1, Number(exam.proctor_settings_version) || 1)
    let changes: any[] = []
    if (version > afterVersion) {
      const { data, error } = await adminClient
        .from('exam_proctor_changes')
        .select('version, created_at')
        .eq('exam_id', session.exam_id)
        .gt('version', afterVersion)
        .order('version', { ascending: true })
        .limit(50)
      if (error) return NextResponse.json({ error: 'Pemberitahuan perubahan belum dapat dimuat.' }, { status: 503 })
      changes = data || []
    }

    return NextResponse.json({
      version,
      settings: {
        enabled: Boolean(exam.proctor_enabled),
        requireFullscreen: Boolean(exam.proctor_require_fullscreen),
        maxViolations: Number(exam.proctor_max_violations) || 3,
        scope: exam.proctor_scope === 'ALL' ? 'ALL' : 'MAIN_ONLY',
        violationAction: exam.proctor_violation_action === 'RECORD_ONLY' ? 'RECORD_ONLY' : 'PAUSE_5M',
      },
      sessionStatus,
      pauseUntil,
      pausedDurationSeconds,
      changes,
    }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('Proctor config polling error:', error)
    return NextResponse.json({ error: 'Gagal memeriksa pembaruan pengawasan.' }, { status: 500 })
  }
}
