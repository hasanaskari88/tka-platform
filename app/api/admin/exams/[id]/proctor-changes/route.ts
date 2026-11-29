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
    const action = body?.action
    const changeIds = Array.isArray(body?.changeIds)
      ? body.changeIds.filter((value: unknown): value is string => typeof value === 'string')
      : []
    if (!['archive', 'restore'].includes(action)) {
      return NextResponse.json({ error: 'Tindakan riwayat pengaturan tidak valid.' }, { status: 400 })
    }
    if (!changeIds.length || changeIds.length > 500 || changeIds.some((value: string) =>
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
    )) return NextResponse.json({ error: 'Pilih minimal satu dan maksimal 500 riwayat.' }, { status: 400 })

    const { data, error } = await auth.adminClient.rpc('manage_exam_proctor_changes', {
      p_exam_id: id,
      p_actor_id: auth.userId,
      p_action: action,
      p_change_ids: changeIds,
      p_reason: typeof body?.reason === 'string' ? body.reason.slice(0, 500) : null,
    })
    if (error) {
      console.error('Pengelolaan riwayat pengaturan gagal:', error)
      return NextResponse.json({ error: 'Riwayat pengaturan gagal dikelola.' }, { status: 400 })
    }
    return NextResponse.json(data)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Kesalahan server.'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const originError = rejectCrossOriginMutation(request)
    if (originError) return originError
    const auth = await requireTrustedAdmin()
    if (!auth.authorized) return NextResponse.json({ error: auth.error }, { status: auth.status })
    const { id } = await context.params
    const body = await request.json()
    const changeId = typeof body?.changeId === 'string' ? body.changeId : ''
    const reason = typeof body?.reason === 'string' ? body.reason.trim().slice(0, 500) : ''
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(changeId)) {
      return NextResponse.json({ error: 'Riwayat konfigurasi tidak valid.' }, { status: 400 })
    }
    if (!reason) return NextResponse.json({ error: 'Alasan penerapan konfigurasi lama wajib diisi.' }, { status: 400 })

    const [{ data: change, error: changeError }, { data: exam, error: examError }] = await Promise.all([
      auth.adminClient.from('exam_proctor_changes')
        .select('id, version, new_settings').eq('exam_id', id).eq('id', changeId).maybeSingle(),
      auth.adminClient.from('exams')
        .select('id, proctor_enabled, proctor_require_fullscreen, proctor_max_violations, proctor_scope, proctor_violation_action, proctor_settings_version')
        .eq('id', id).maybeSingle(),
    ])
    if (changeError || !change) return NextResponse.json({ error: 'Riwayat konfigurasi tidak ditemukan.' }, { status: 404 })
    if (examError || !exam) return NextResponse.json({ error: 'Paket ujian tidak ditemukan.' }, { status: 404 })

    const saved = change.new_settings || {}
    const enabled = typeof saved.enabled === 'boolean' ? saved.enabled : Boolean(exam.proctor_enabled)
    const requireFullscreen = typeof saved.requireFullscreen === 'boolean' ? saved.requireFullscreen : false
    const maxViolations = Number.isInteger(Number(saved.maxViolations)) ? Number(saved.maxViolations) : Number(exam.proctor_max_violations || 3)
    const scope = saved.scope === 'ALL' || saved.scope === 'MAIN_ONLY' ? saved.scope : (exam.proctor_scope === 'ALL' ? 'ALL' : 'MAIN_ONLY')
    const violationAction = saved.violationAction === 'RECORD_ONLY' || saved.violationAction === 'PAUSE_5M'
      ? saved.violationAction : (exam.proctor_violation_action === 'RECORD_ONLY' ? 'RECORD_ONLY' : 'PAUSE_5M')
    if (maxViolations < 1 || maxViolations > 50) return NextResponse.json({ error: 'Batas pelanggaran pada riwayat tidak valid.' }, { status: 400 })

    const { data: result, error } = await auth.adminClient.rpc('apply_exam_proctor_settings', {
      p_exam_id: id,
      p_actor_id: auth.userId,
      p_enabled: enabled,
      p_require_fullscreen: requireFullscreen,
      p_max_violations: maxViolations,
      p_reason: `Penerapan ulang konfigurasi versi ${change.version}: ${reason}`,
      p_pause_sessions: false,
      p_expected_version: Number(exam.proctor_settings_version) || 1,
      p_scope: scope,
      p_violation_action: violationAction,
    })
    if (error) {
      const conflict = /telah diubah oleh guru lain/i.test(error.message)
      return NextResponse.json({ error: error.message }, { status: conflict ? 409 : 400 })
    }
    return NextResponse.json({ success: true, result })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Kesalahan server.'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
