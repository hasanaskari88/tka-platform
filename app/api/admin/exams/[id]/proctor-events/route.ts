import { NextResponse } from 'next/server'
import { requireTrustedAdmin } from '@/lib/supabase/trusted-admin'

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireTrustedAdmin()
    if (!auth.authorized) return NextResponse.json({ error: auth.error }, { status: auth.status })

    const { id } = await context.params
    const { data, error } = await auth.adminClient
      .from('exam_proctor_events')
      .select('id, session_id, user_id, event_type, violation_number, occurred_at')
      .eq('exam_id', id)
      .order('occurred_at', { ascending: false })
      .limit(500)

    if (error) return NextResponse.json({ error: error.message }, { status: 400 })

    const { data: changes, error: changesError } = await auth.adminClient
      .from('exam_proctor_changes')
      .select('id, changed_by, version, reason, previous_settings, new_settings, paused_sessions, affected_sessions, created_at')
      .eq('exam_id', id)
      .order('version', { ascending: false })
      .limit(100)

    if (changesError) return NextResponse.json({ error: 'Riwayat perubahan pengawasan belum dapat dimuat.' }, { status: 503 })
    return NextResponse.json({ events: data || [], changes: changes || [] })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Kesalahan server.'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
