import { NextResponse } from 'next/server'
import { requireTrustedAdmin } from '@/lib/supabase/trusted-admin'

async function fetchAllRows(buildQuery: () => any) {
  const rows: any[] = []
  for (let offset = 0; offset < 20000; offset += 500) {
    const { data, error } = await buildQuery().range(offset, offset + 499)
    if (error) return { data: null, error }
    rows.push(...(data || []))
    if (!data || data.length < 500) break
  }
  return { data: rows, error: null }
}

function rejectCrossOriginMutation(request: Request) {
  const origin = request.headers.get('origin')
  if (!origin || origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: 'Permintaan lintas situs ditolak.' }, { status: 403 })
  }
  return null
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireTrustedAdmin()
    if (!auth.authorized) return NextResponse.json({ error: auth.error }, { status: auth.status })
    const { id } = await context.params
    const [notesResult, actionsResult] = await Promise.all([
      fetchAllRows(() => auth.adminClient.from('exam_session_notes')
        .select('id, session_id, user_id, content, created_at, updated_at, archived_at, archived_by')
        .eq('exam_id', id).neq('content', '')
        .order('updated_at', { ascending: false })),
      fetchAllRows(() => auth.adminClient.from('exam_session_note_actions')
        .select('id, note_id, session_id, user_id, action, actor_id, reason, created_at')
        .eq('exam_id', id).order('created_at', { ascending: false })),
    ])
    if (notesResult.error || actionsResult.error) {
      console.error('Gagal memuat pengelolaan catatan siswa:', notesResult.error || actionsResult.error)
      return NextResponse.json({ error: 'Catatan siswa belum dapat dimuat.' }, { status: 503 })
    }
    return NextResponse.json({
      notes: notesResult.data || [],
      actions: actionsResult.data || [],
    }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Kesalahan server.'
    return NextResponse.json({ error: message }, { status: 500 })
  }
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
    const noteIds = Array.isArray(body?.noteIds)
      ? body.noteIds.filter((value: unknown): value is string => typeof value === 'string')
      : null
    if (!['archive', 'restore', 'delete', 'delete_all_archived'].includes(action)) {
      return NextResponse.json({ error: 'Tindakan catatan siswa tidak valid.' }, { status: 400 })
    }
    if (action !== 'delete_all_archived' && (!noteIds?.length || noteIds.length > 500)) {
      return NextResponse.json({ error: 'Pilih minimal satu dan maksimal 500 catatan.' }, { status: 400 })
    }
    if (noteIds && noteIds.some((value: string) =>
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
    )) return NextResponse.json({ error: 'ID catatan tidak valid.' }, { status: 400 })

    const { data, error } = await auth.adminClient.rpc('manage_exam_session_notes', {
      p_exam_id: id,
      p_actor_id: auth.userId,
      p_action: action,
      p_note_ids: noteIds,
      p_reason: typeof body?.reason === 'string' ? body.reason.slice(0, 500) : null,
    })
    if (error) {
      console.error('Pengelolaan catatan siswa gagal:', error)
      return NextResponse.json({ error: 'Catatan siswa gagal dikelola.' }, { status: 400 })
    }
    return NextResponse.json(data)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Kesalahan server.'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
