import { NextRequest, NextResponse } from 'next/server'
import { requireTrustedAdmin } from '@/lib/supabase/trusted-admin'

export async function PATCH(request: NextRequest) {
  const access = await requireTrustedAdmin()
  if (!access.authorized) {
    return NextResponse.json({ error: access.error }, { status: access.status })
  }

  try {
    const body = await request.json()
    if (typeof body.enabled !== 'boolean') {
      return NextResponse.json({ error: 'Status Maintenance tidak valid.' }, { status: 400 })
    }

    const message = typeof body.message === 'string' ? body.message.slice(0, 300) : null
    const { data, error } = await access.adminClient.rpc('set_platform_maintenance', {
      p_enabled: body.enabled,
      p_actor_id: access.userId,
      p_message: message,
    })

    if (error) {
      if (error.code === '55000' && error.message.includes('active_exam_sessions:')) {
        const count = Number(error.message.split('active_exam_sessions:')[1]) || 0
        return NextResponse.json({
          error: 'Maintenance belum dapat diaktifkan karena masih ada ujian berjalan.',
          activeSessions: count,
        }, { status: 409 })
      }
      if (error.code === '42501') {
        return NextResponse.json({ error: 'Akun ini tidak memiliki hak untuk mengubah Maintenance.' }, { status: 403 })
      }
      console.error('Maintenance update failed:', error)
      return NextResponse.json({ error: 'Gagal menyimpan status Maintenance.' }, { status: 500 })
    }

    return NextResponse.json({ success: true, maintenance: data }, {
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    })
  } catch (error) {
    console.error('Maintenance PATCH failed:', error)
    return NextResponse.json({ error: 'Permintaan Maintenance tidak dapat diproses.' }, { status: 500 })
  }
}
