import { NextResponse } from 'next/server'
import { requireTrustedAdmin } from '@/lib/supabase/trusted-admin'

function rejectCrossOriginMutation(request: Request) {
  const origin = request.headers.get('origin')
  if (!origin || origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: 'Permintaan lintas situs ditolak.' }, { status: 403 })
  }
  return null
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const originError = rejectCrossOriginMutation(request)
    if (originError) return originError

    const auth = await requireTrustedAdmin()
    if (!auth.authorized) return NextResponse.json({ error: auth.error }, { status: auth.status })

    const { id } = await context.params
    const body = await request.json()

    const { data: existingExam, error: examLookupError } = await auth.adminClient
      .from('exams')
      .select('id, proctor_enabled, proctor_require_fullscreen, proctor_max_violations, proctor_scope, proctor_violation_action, proctor_settings_version')
      .eq('id', id)
      .maybeSingle()

    if (examLookupError || !existingExam) {
      return NextResponse.json({ error: 'Paket ujian tidak ditemukan.' }, { status: 404 })
    }

    const enabled = body.enabled
    const requireFullscreen = body.requireFullscreen
    const maxViolations = Number(body.maxViolations)
    // Halaman admin yang masih memakai bundle lama boleh tidak mengirim dua opsi tambahan.
    // Dalam kasus itu, pertahankan nilai tersimpan; nilai eksplisit yang tidak sah tetap ditolak.
    const scope = body.scope === undefined
      ? (existingExam.proctor_scope === 'ALL' ? 'ALL' : 'MAIN_ONLY')
      : body.scope === 'ALL' ? 'ALL' : body.scope === 'MAIN_ONLY' ? 'MAIN_ONLY' : ''
    const violationAction = body.violationAction === undefined
      ? (existingExam.proctor_violation_action === 'RECORD_ONLY' ? 'RECORD_ONLY' : 'PAUSE_5M')
      : body.violationAction === 'RECORD_ONLY' ? 'RECORD_ONLY' : body.violationAction === 'PAUSE_5M' ? 'PAUSE_5M' : ''
    const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 500) : ''
    const pauseSessions = body.pauseSessions === true

    if (typeof enabled !== 'boolean' || typeof requireFullscreen !== 'boolean' ||
      !Number.isInteger(maxViolations) || maxViolations < 1 || maxViolations > 50 || !scope || !violationAction) {
      return NextResponse.json({ error: 'Pengaturan pengawasan tidak valid.' }, { status: 400 })
    }

    const { data: result, error } = await auth.adminClient.rpc('apply_exam_proctor_settings', {
      p_exam_id: id,
      p_actor_id: auth.userId,
      p_enabled: enabled,
      p_require_fullscreen: requireFullscreen,
      p_max_violations: maxViolations,
      p_reason: reason || null,
      p_pause_sessions: pauseSessions,
      p_expected_version: Number(existingExam.proctor_settings_version) || 1,
      p_scope: scope,
      p_violation_action: violationAction,
    })

    if (error) {
      const conflict = /telah diubah oleh guru lain/i.test(error.message)
      return NextResponse.json({ error: error.message }, { status: conflict ? 409 : 400 })
    }

    const { data: settings, error: settingsError } = await auth.adminClient
      .from('exams')
      .select('id, proctor_enabled, proctor_require_fullscreen, proctor_max_violations, proctor_scope, proctor_violation_action, proctor_settings_version')
      .eq('id', id)
      .single()

    if (settingsError || !settings) {
      return NextResponse.json({ error: 'Perubahan tersimpan, tetapi konfigurasi terbaru belum dapat dibaca. Muat ulang halaman.' }, { status: 503 })
    }

    return NextResponse.json({ success: true, result, settings })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Kesalahan server.'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
