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
