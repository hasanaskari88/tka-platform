import { NextResponse } from 'next/server'
import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import { requireTrustedAdmin } from '@/lib/supabase/trusted-admin'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

type SnapshotRow = Record<string, unknown>
type Snapshot = {
  generated_at?: string
  tables?: SnapshotRow[]
  indexes?: SnapshotRow[]
  functions?: SnapshotRow[]
  triggers?: SnapshotRow[]
  policies?: SnapshotRow[]
  enums?: SnapshotRow[]
  privileges?: SnapshotRow[]
}

const CATEGORIES = [
  { key: 'tables', label: 'Tabel, kolom, constraint, dan RLS', identity: ['schema_name', 'table_name'] },
  { key: 'indexes', label: 'Indeks', identity: ['schema_name', 'table_name', 'index_name'] },
  { key: 'functions', label: 'Fungsi', identity: ['schema_name', 'name', 'arguments'] },
  { key: 'triggers', label: 'Trigger', identity: ['schema_name', 'table_name', 'name'] },
  { key: 'policies', label: 'Kebijakan RLS', identity: ['schema_name', 'table_name', 'name'] },
  { key: 'enums', label: 'Enum', identity: ['schema_name', 'name'] },
  { key: 'privileges', label: 'Hak akses tabel', identity: ['schema_name', 'table_name', 'role_name'] },
] as const

function identity(row: SnapshotRow, fields: readonly string[]) {
  return fields.map((field) => String(row[field] ?? '')).join('|')
}

function canonical(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']'
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b))
    return '{' + entries.map(([key, item]) => JSON.stringify(key) + ':' + canonical(item)).join(',') + '}'
  }
  return JSON.stringify(value) ?? 'null'
}

function compareSnapshots(production: Snapshot, test: Snapshot) {
  return CATEGORIES.map((category) => {
    const prodRows = (production[category.key] || []) as SnapshotRow[]
    const testRows = (test[category.key] || []) as SnapshotRow[]
    const prodMap = new Map(prodRows.map((row) => [identity(row, category.identity), row]))
    const testMap = new Map(testRows.map((row) => [identity(row, category.identity), row]))
    const onlyProduction: string[] = []
    const onlyTest: string[] = []
    const different: string[] = []
    const same: string[] = []

    for (const [key, row] of prodMap) {
      const counterpart = testMap.get(key)
      if (!counterpart) onlyProduction.push(key)
      else if (canonical(row) !== canonical(counterpart)) different.push(key)
      else same.push(key)
    }
    for (const key of testMap.keys()) {
      if (!prodMap.has(key)) onlyTest.push(key)
    }

    return {
      key: category.key,
      label: category.label,
      productionCount: prodRows.length,
      testCount: testRows.length,
      sameCount: same.length,
      onlyProduction,
      onlyTest,
      different,
    }
  })
}

export async function GET() {
  const access = await requireTrustedAdmin()
  if (!access.authorized) {
    return NextResponse.json({ error: access.error }, { status: access.status })
  }

  const testUrl = process.env.TEST_SUPABASE_URL
  const testServiceRoleKey = process.env.TEST_SUPABASE_SERVICE_ROLE_KEY
  if (!testUrl || !testServiceRoleKey) {
    return NextResponse.json({
      error: 'Koneksi pemeriksaan Test belum tersedia. Atur TEST_SUPABASE_URL dan TEST_SUPABASE_SERVICE_ROLE_KEY pada environment server Production.',
      code: 'TEST_CONNECTION_NOT_CONFIGURED',
    }, { status: 424, headers: { 'Cache-Control': 'no-store' } })
  }

  const productionUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || ''
  if (testUrl.replace(/\/$/, '') === productionUrl.replace(/\/$/, '')) {
    return NextResponse.json({ error: 'Koneksi Test menunjuk ke database Production. Pemeriksaan dihentikan untuk mencegah perbandingan diri sendiri.' }, { status: 409 })
  }

  try {
    const testClient = createSupabaseClient(testUrl, testServiceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
      global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }) },
    })

    const [productionResult, testResult] = await Promise.all([
      access.adminClient.rpc('platform_schema_snapshot'),
      testClient.rpc('platform_schema_snapshot'),
    ])

    if (productionResult.error || testResult.error) {
      console.error('Schema inspection RPC failed:', {
        production: productionResult.error?.message,
        test: testResult.error?.message,
      })
      return NextResponse.json({
        error: 'Pemeriksaan metadata gagal. Pastikan fungsi platform_schema_snapshot sudah diterapkan pada kedua database.',
        code: 'SCHEMA_INSPECTOR_NOT_READY',
      }, { status: 503, headers: { 'Cache-Control': 'no-store' } })
    }

    const production = productionResult.data as Snapshot
    const test = testResult.data as Snapshot
    if (!production || !test) {
      return NextResponse.json({ error: 'Salah satu database tidak mengembalikan metadata.' }, { status: 502 })
    }

    const comparison = compareSnapshots(production, test)
    const totals = comparison.reduce((total, item) => ({
      same: total.same + item.sameCount,
      onlyProduction: total.onlyProduction + item.onlyProduction.length,
      onlyTest: total.onlyTest + item.onlyTest.length,
      different: total.different + item.different.length,
    }), { same: 0, onlyProduction: 0, onlyTest: 0, different: 0 })

    return NextResponse.json({
      success: true,
      inspectedAt: new Date().toISOString(),
      productionGeneratedAt: production.generated_at || null,
      testGeneratedAt: test.generated_at || null,
      totals,
      categories: comparison,
      mode: 'read-only',
    }, { headers: { 'Cache-Control': 'no-store, max-age=0' } })
  } catch (error) {
    console.error('Dynamic schema inspection failed:', error)
    return NextResponse.json({ error: 'Pemeriksaan database tidak dapat diselesaikan.' }, { status: 500 })
  }
}
