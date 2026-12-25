import { timingSafeEqual } from 'node:crypto'
import { connection, NextResponse } from 'next/server'
import { createServiceRoleClient } from '@/lib/supabase/service-role'
import { validateGrisanQuestionSnapshot } from '@/lib/integrations/grisan-question-snapshot.mjs'

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, {
    status,
    headers: { 'Cache-Control': 'no-store, private' },
  })
}

function hasValidBearerToken(request: Request) {
  const expected = process.env.GRISAN_QUESTION_SYNC_TOKEN || ''
  const authorization = request.headers.get('authorization') || ''
  const match = /^Bearer\\s+(.+)$/i.exec(authorization)
  if (!expected || !match) return false
  const suppliedBytes = Buffer.from(match[1], 'utf8')
  const expectedBytes = Buffer.from(expected, 'utf8')
  return suppliedBytes.length === expectedBytes.length &&
    timingSafeEqual(suppliedBytes, expectedBytes)
}

export async function GET(request: Request) {
  // Cache Components requires request-time work to be declared with connection().
  // Node.js is the default Route Handler runtime; avoid incompatible segment config.
  await connection()
  if (!hasValidBearerToken(request)) {
    return jsonError('Akses integrasi tidak diizinkan.', 401)
  }

  try {
    // Always use production data, regardless of caller-controlled database headers.
    const admin = await createServiceRoleClient('prod')
    const { data, error } = await admin.rpc('get_grisan_question_snapshot')

    if (error) {
      console.error('[Grisan question integration] Snapshot RPC failed:', error.message)
      return jsonError('Snapshot bank soal belum dapat disiapkan. Data sumber tidak diubah.', 503)
    }

    const validation = validateGrisanQuestionSnapshot(data)
    if (!validation.ok) {
      console.error('[Grisan question integration] Snapshot validation failed:', validation.reason)
      return jsonError('Snapshot bank soal tidak lengkap atau melewati batas integrasi.', 422)
    }

    return NextResponse.json(data, {
      headers: {
        'Cache-Control': 'no-store, private',
        'Content-Type': 'application/json; charset=utf-8',
        'X-Grisan-Snapshot-Version': '1',
      },
    })
  } catch (error) {
    console.error('[Grisan question integration] Request failed:', error)
    return jsonError('Layanan sinkronisasi bank soal belum tersedia.', 503)
  }
}
