import { NextRequest, NextResponse } from 'next/server'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const CONTROL_URL = 'https://tka-runtime-control.tka-platform-control.workers.dev/state'
const EXPECTED = {
  prod: 'twjdguiihtettgfwpivg',
  test: 'wpwlnfnpxybspkobconj',
} as const

type Target = keyof typeof EXPECTED
type Mode = 'planned' | 'force'

function configFor(target: Target) {
  const url = target === 'prod' ? process.env.NEXT_PUBLIC_SUPABASE_URL : process.env.TEST_SUPABASE_URL
  const key = target === 'prod' ? process.env.SUPABASE_SERVICE_ROLE_KEY : process.env.TEST_SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new Error('Konfigurasi service-role untuk target ' + target + ' belum tersedia.')
  const actualRef = new URL(url).hostname.split('.')[0]
  if (actualRef !== EXPECTED[target]) throw new Error('Identitas proyek tujuan tidak sesuai.')
  return { url, key }
}

function clientFor(target: Target): SupabaseClient {
  const config = configFor(target)
  return createClient(config.url, config.key, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }) },
  })
}

async function syncStatusFor(target: Target) {
  const client = clientFor(target)
  const { data, error } = await client.rpc('platform_sync_outbox_status')
  if (error || !data || typeof data.pending_events !== 'number') {
    throw new Error('Status outbox/sequence untuk ' + target + ' belum tersedia.')
  }
  return data as {
    pending_events: number
    sequence_mismatches: number
    sequences: Record<string, number>
  }
}

async function verifyDatabase(target: Target) {
  const client = clientFor(target)
  const { data, error } = await client.rpc('platform_schema_snapshot')
  if (error || !data || !Array.isArray(data.tables) || !Array.isArray(data.functions)) {
    throw new Error('Inspektor database ' + target + ' belum siap.')
  }
}

export async function POST(request: NextRequest) {
  const authorization = request.headers.get('authorization')
  if (!authorization || !authorization.startsWith('Bearer ')) {
    return NextResponse.json({ error: 'Token operator diperlukan.' }, { status: 401 })
  }

  let workerState: { authorized?: boolean; maintenance?: boolean; target?: Target }
  try {
    const response = await fetch(CONTROL_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: authorization },
      body: JSON.stringify({ authorize: true }),
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    })
    workerState = await response.json()
    if (!response.ok || workerState.authorized !== true) {
      return NextResponse.json({ error: 'Token operator tidak valid.' }, { status: 401 })
    }
  } catch {
    return NextResponse.json({ error: 'Kontrol Worker tidak tersedia.' }, { status: 503 })
  }

  if (workerState.maintenance !== true || (workerState.target !== 'prod' && workerState.target !== 'test')) {
    return NextResponse.json({ error: 'Maintenance harus aktif dan target Worker harus valid.' }, { status: 409 })
  }

  let body: { target?: unknown; mode?: unknown }
  try { body = await request.json() } catch {
    return NextResponse.json({ error: 'Payload tidak valid.' }, { status: 400 })
  }
  const target = body.target
  const mode = body.mode
  if ((target !== 'prod' && target !== 'test') || (mode !== 'planned' && mode !== 'force')) {
    return NextResponse.json({ error: 'Target atau mode perpindahan tidak valid.' }, { status: 400 })
  }
  if (target === workerState.target) {
    return NextResponse.json({ success: true, unchanged: true, target, maintenance: true })
  }
  if (mode === 'force' && !(workerState.target === 'prod' && target === 'test')) {
    return NextResponse.json({ error: 'Force Switch hanya untuk perpindahan darurat Production ke Test.' }, { status: 400 })
  }

  try {
    // Inspect both databases first. The outbox status check below is deliberately
    // the final database gate immediately before the Worker target is changed.
    if (mode === 'planned') {
      await verifyDatabase(workerState.target)
      await verifyDatabase(target)
    } else {
      // Emergency force only probes Test; Production may be offline.
      await verifyDatabase(target)
    }

    // Planned switching/failback is blocked unless both outboxes are empty.
    // Emergency force to Test deliberately skips source-dependent sync checks.
    if (mode === 'planned') {
      const [sourceStatus, destinationStatus] = await Promise.all([
        syncStatusFor(workerState.target),
        syncStatusFor(target),
      ])
      const sourceSequences = sourceStatus.sequences || {}
      const destinationSequences = destinationStatus.sequences || {}
      const sourceSequenceKeys = Object.keys(sourceSequences).sort()
      const destinationSequenceKeys = Object.keys(destinationSequences).sort()
      const sequenceKeysMatch = sourceSequenceKeys.join('|') === destinationSequenceKeys.join('|')
      const sequenceBehind = Object.entries(sourceSequences).some(
        ([name, value]) => Number(destinationSequences[name] ?? -1) < Number(value)
      )
      if (
        sourceStatus.pending_events !== 0 ||
        destinationStatus.pending_events !== 0 ||
        sourceStatus.sequence_mismatches !== 0 ||
        destinationStatus.sequence_mismatches !== 0 ||
        !sequenceKeysMatch ||
        sequenceBehind
      ) {
        return NextResponse.json({
          error: 'Sinkronisasi belum tuntas: antrean kedua arah harus kosong dan sequence tujuan tidak boleh tertinggal.',
          sourcePending: sourceStatus.pending_events,
          destinationPending: destinationStatus.pending_events,
          sourceSequenceMismatches: sourceStatus.sequence_mismatches,
          destinationSequenceMismatches: destinationStatus.sequence_mismatches,
          sequenceKeysMatch,
          sequenceBehind,
          code: 'SYNC_NOT_READY',
        }, { status: 409 })
      }
    } else {
      // Emergency force skips source access, but still rejects a target whose own
      // sequence is behind its stored rows.
      const targetStatus = await syncStatusFor(target)
      if (targetStatus.sequence_mismatches !== 0) {
        return NextResponse.json({
          error: 'Sequence database Test belum aman. Force Switch dibatalkan.',
          sequenceMismatches: targetStatus.sequence_mismatches,
          code: 'TARGET_SEQUENCE_UNSAFE',
        }, { status: 409 })
      }
    }

    // No awaited database work is performed between this final status gate
    // and the Worker target update.
    const response = await fetch(CONTROL_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: authorization },
      body: JSON.stringify({ target }),
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    })
    const updated = await response.json()
    if (!response.ok || updated.target !== target || updated.maintenance !== true) {
      return NextResponse.json({ error: updated.error || 'Worker menolak perpindahan target.' }, { status: 409 })
    }

    return NextResponse.json({
      success: true,
      from: workerState.target,
      target,
      mode,
      maintenance: true,
      verifiedAt: new Date().toISOString(),
      note: mode === 'force'
        ? 'Source Production tidak disinkronkan; gunakan Test terakhir yang berhasil diperbarui dan perhitungkan recovery-point gap.'
        : 'Outbox sumber kosong dan identitas database tujuan telah diverifikasi.',
    }, { headers: { 'Cache-Control': 'no-store, max-age=0' } })
  } catch (error) {
    console.error('Runtime database switch rejected:', error)
    return NextResponse.json({
      error: error instanceof Error ? error.message : 'Perpindahan database gagal diverifikasi.',
    }, { status: 503 })
  }
}
