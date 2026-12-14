import { NextRequest, NextResponse } from 'next/server'
import { createHash } from 'node:crypto'
import { createClient as createSupabaseClient, type SupabaseClient } from '@supabase/supabase-js'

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

type EnvironmentStatus = {
  role: 'Sumber resmi' | 'Lingkungan standby'
  configured: boolean
  identity: 'match' | 'mismatch' | 'unknown'
  reachable: 'yes' | 'no' | 'unknown'
  inspector: 'ready' | 'failed' | 'not_checked'
  checkedAt: string
  elapsedMs: number
  errorCode: string | null
}

const EXPECTED = {
  production: 'twjdguiihtettgfwpivg',
  test: 'wpwlnfnpxybspkobconj',
} as const

const CATEGORIES = [
  { key: 'tables', label: 'Tabel, kolom, constraint, dan RLS', identity: ['schema_name', 'table_name'] },
  { key: 'indexes', label: 'Indeks', identity: ['schema_name', 'table_name', 'index_name'] },
  { key: 'functions', label: 'Fungsi', identity: ['schema_name', 'name', 'arguments'] },
  { key: 'triggers', label: 'Trigger', identity: ['schema_name', 'table_name', 'name'] },
  { key: 'policies', label: 'Kebijakan RLS', identity: ['schema_name', 'table_name', 'name'] },
  { key: 'enums', label: 'Enum', identity: ['schema_name', 'name'] },
  { key: 'privileges', label: 'Hak akses tabel', identity: ['schema_name', 'table_name', 'role_name'] },
] as const

function isValidSnapshot(value: unknown): value is Snapshot {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const snapshot = value as Record<string, unknown>

  return CATEGORIES.every((category) => {
    const rows = snapshot[category.key]
    if (!Array.isArray(rows)) return false

    const seen = new Set<string>()
    for (const row of rows) {
      if (!row || typeof row !== 'object' || Array.isArray(row)) return false
      const record = row as SnapshotRow
      if (category.identity.some((field) => typeof record[field] !== 'string' && typeof record[field] !== 'number')) return false
      const key = identity(record, category.identity)
      if (seen.has(key)) return false
      seen.add(key)
    }
    return true
  })
}

function projectRef(value: string): string | null {
  try {
    const parsed = new URL(value)
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.port) return null
    if ((parsed.pathname !== '' && parsed.pathname !== '/') || parsed.search || parsed.hash) return null
    const host = parsed.hostname
    const match = host.match(/^([a-z0-9-]+)\.supabase\.co$/i)
    return match?.[1] ?? null
  } catch {
    return null
  }
}

function canonical(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']'
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b))
    return '{' + entries.map(([key, item]) => JSON.stringify(key) + ':' + canonical(item)).join(',') + '}'
  }
  return JSON.stringify(value) ?? 'null'
}

function identity(row: SnapshotRow, fields: readonly string[]) {
  return JSON.stringify(fields.map((field) => row[field]))
}

function safeValue(value: unknown): unknown {
  if (value === null || typeof value === 'boolean' || typeof value === 'number') return value
  if (typeof value === 'string') {
    const clean = value.replace(/(sb_secret_[a-zA-Z0-9_-]+|eyJ[a-zA-Z0-9._-]{20,})/gi, '[REDACTED]')
    return clean.length > 180 ? clean.slice(0, 177) + '...' : clean
  }
  if (Array.isArray(value)) {
    const items = value.slice(0, 50).map(safeValue)
    return value.length > 50 ? [...items, { truncated_items: value.length - 50 }] : items
  }
  if (value && typeof value === 'object') {
    const result: Record<string, unknown> = {}
    for (const [key, item] of Object.entries(value as Record<string, unknown>).slice(0, 30)) {
      // Function bodies and arbitrary definitions are never sent to the browser.
      if (/^(definition|prosrc|source|qual|with_check|using|check|default)$/i.test(key) && typeof item === 'string') {
        result[key] = `sha256:${createHash('sha256').update(item).digest('hex').slice(0, 16)}`
      } else {
        result[key] = safeValue(item)
      }
    }
    return result
  }
  return String(value)
}

function safeAttribute(name: string, value: unknown): unknown {
  if (/^(definition|prosrc|source|qual|with_check|using|check|default)$/i.test(name) && typeof value === 'string') {
    return `sha256:${createHash('sha256').update(value).digest('hex').slice(0, 16)}`
  }
  return safeValue(value)
}

function compareSnapshots(production: Snapshot, test: Snapshot) {
  const categories = CATEGORIES.map((category) => {
    const prodRows = (production[category.key] || []) as SnapshotRow[]
    const testRows = (test[category.key] || []) as SnapshotRow[]
    const prodMap = new Map(prodRows.map((row) => [identity(row, category.identity), row]))
    const testMap = new Map(testRows.map((row) => [identity(row, category.identity), row]))
    const differences: Array<{
      object: string
      status: 'only_production' | 'only_test' | 'different'
      attributes: Array<{ name: string; production?: unknown; test?: unknown }>
      attributesTruncated?: boolean
      totalChangedAttributes?: number
    }> = []
    let sameCount = 0

    for (const [key, prodRow] of prodMap) {
      const testRow = testMap.get(key)
      if (!testRow) {
        differences.push({ object: key, status: 'only_production', attributes: [] })
        continue
      }
      const attrs = new Set([...Object.keys(prodRow), ...Object.keys(testRow)])
      const changed = [...attrs].filter((attr) => canonical(prodRow[attr]) !== canonical(testRow[attr]))
      if (changed.length === 0) {
        sameCount++
      } else {
        differences.push({
          object: key,
          status: 'different',
          totalChangedAttributes: changed.length,
          attributesTruncated: changed.length > 20,
          attributes: changed.slice(0, 20).map((name) => ({
            name,
            production: safeAttribute(name, prodRow[name]),
            test: safeAttribute(name, testRow[name]),
          })),
        })
      }
    }
    for (const [key] of testMap) {
      if (!prodMap.has(key)) differences.push({ object: key, status: 'only_test', attributes: [] })
    }

    return {
      key: category.key,
      label: category.label,
      status: 'compared' as const,
      productionCount: prodRows.length,
      testCount: testRows.length,
      sameCount,
      differenceCount: differences.length,
      differences,
    }
  })

  const totals = categories.reduce((sum, item) => {
    for (const difference of item.differences) {
      if (difference.status === 'only_production') sum.onlyProduction++
      else if (difference.status === 'only_test') sum.onlyTest++
      else sum.different++
    }
    sum.same += item.sameCount
    return sum
  }, { same: 0, onlyProduction: 0, onlyTest: 0, different: 0 })

  return { categories, totals }
}


async function inspectOutbox(client: SupabaseClient): Promise<{ status: { pending_events: number; oldest_pending_at: string | null; sequence_mismatches: number; sequences: Record<string, number> } | null; error: string | null }> {
  try {
    const { data, error } = await client.rpc('platform_sync_outbox_status')
    if (error || !data || typeof data !== 'object'
      || typeof data.pending_events !== 'number'
      || typeof data.sequence_mismatches !== 'number'
      || !data.sequences || typeof data.sequences !== 'object') {
      return { status: null, error: 'OUTBOX_STATUS_FAILED' }
    }
    return {
      status: {
        pending_events: data.pending_events,
        oldest_pending_at: typeof data.oldest_pending_at === 'string' ? data.oldest_pending_at : null,
        sequence_mismatches: data.sequence_mismatches,
        sequences: data.sequences as Record<string, number>,
      },
      error: null,
    }
  } catch {
    return { status: null, error: 'OUTBOX_STATUS_FAILED' }
  }
}

async function probeConnectivity(url: string, key: string): Promise<'yes' | 'no'> {
  const response = await fetch(new URL('/rest/v1/', url), {
    method: 'GET',
    headers: { apikey: key, Authorization: `Bearer ${key}` },
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  })
  // Any HTTP response proves the PostgREST endpoint was reached.
  return response.status < 500 ? 'yes' : 'no'
}

async function inspectEnvironment(args: {
  url: string
  key: string
  expectedRef: string
  role: EnvironmentStatus['role']
  client: SupabaseClient
}): Promise<{ status: EnvironmentStatus; snapshot: Snapshot | null }> {
  const started = Date.now()
  const checkedAt = new Date().toISOString()
  const actualRef = projectRef(args.url)
  const identityStatus: EnvironmentStatus['identity'] =
    actualRef === null ? 'unknown' : actualRef === args.expectedRef ? 'match' : 'mismatch'

  const status: EnvironmentStatus = {
    role: args.role,
    configured: Boolean(args.url && args.key),
    identity: identityStatus,
    reachable: 'unknown',
    inspector: 'not_checked',
    checkedAt,
    elapsedMs: 0,
    errorCode: null,
  }

  if (!status.configured) {
    status.errorCode = 'CONFIG_MISSING'
    status.elapsedMs = Date.now() - started
    return { status, snapshot: null }
  }
  if (identityStatus !== 'match') {
    status.errorCode = identityStatus === 'mismatch' ? 'PROJECT_ID_MISMATCH' : 'PROJECT_ID_UNKNOWN'
    status.elapsedMs = Date.now() - started
    return { status, snapshot: null }
  }

  try {
    status.reachable = await probeConnectivity(args.url, args.key)
    if (status.reachable === 'no') status.errorCode = 'ENDPOINT_UNREACHABLE'
  } catch {
    status.reachable = 'no'
    status.errorCode = 'ENDPOINT_UNREACHABLE'
  }

  try {
    const { data, error } = await args.client.rpc('platform_schema_snapshot')
    if (error || !isValidSnapshot(data)) {
      status.inspector = 'failed'
      status.errorCode ||= 'SCHEMA_INSPECTOR_FAILED'
    } else {
      status.inspector = 'ready'
      // A successful RPC is stronger evidence that the database API is reachable.
      status.reachable = 'yes'
      if (status.errorCode === 'ENDPOINT_UNREACHABLE') status.errorCode = null
    }
    status.elapsedMs = Date.now() - started
    return { status, snapshot: status.inspector === 'ready' ? data as Snapshot : null }
  } catch {
    status.inspector = 'failed'
    status.errorCode ||= 'SCHEMA_INSPECTOR_FAILED'
    status.elapsedMs = Date.now() - started
    return { status, snapshot: null }
  }
}

export async function GET(request: NextRequest) {
  const authorization = request.headers.get('authorization')
  if (!authorization || !authorization.startsWith('Bearer ')) {
    return NextResponse.json({ error: 'Token operator diperlukan.', code: 'OPERATOR_REQUIRED' }, {
      status: 401, headers: { 'Cache-Control': 'no-store' },
    })
  }

  let operatorState: { authorized?: boolean }
  try {
    const response = await fetch('https://tka-runtime-control.tka-platform-control.workers.dev/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: authorization },
      body: JSON.stringify({ authorize: true }),
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    })
    operatorState = await response.json()
    if (!response.ok || operatorState.authorized !== true) {
      return NextResponse.json({ error: 'Token operator tidak valid.', code: 'OPERATOR_INVALID' }, {
        status: 401, headers: { 'Cache-Control': 'no-store' },
      })
    }
  } catch {
    return NextResponse.json({ error: 'Kontrol runtime tidak tersedia.', code: 'WORKER_UNAVAILABLE' }, {
      status: 503, headers: { 'Cache-Control': 'no-store' },
    })
  }

  const productionUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || ''
  const productionKey = process.env.SUPABASE_SERVICE_ROLE_KEY || ''
  const testUrl = process.env.TEST_SUPABASE_URL || ''
  const testKey = process.env.TEST_SUPABASE_SERVICE_ROLE_KEY || ''

  const prodRef = projectRef(productionUrl)
  const testRef = projectRef(testUrl)
  const sameProject = Boolean(prodRef && testRef && prodRef === testRef)

  let productionClient: SupabaseClient | null = null
  if (productionUrl && productionKey && projectRef(productionUrl)) {
    try {
      productionClient = createSupabaseClient(productionUrl, productionKey, {
        auth: { autoRefreshToken: false, persistSession: false },
        global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }) },
      })
    } catch { productionClient = null }
  }
  let testClient: SupabaseClient | null = null
  if (testUrl && testKey && projectRef(testUrl)) {
    try {
      testClient = createSupabaseClient(testUrl, testKey, {
        auth: { autoRefreshToken: false, persistSession: false },
        global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }) },
      })
    } catch {
      testClient = null
    }
  }

  const [production, test] = await Promise.all([
    productionUrl && productionKey && productionClient
      ? inspectEnvironment({
          url: productionUrl, key: productionKey, expectedRef: sameProject ? '__identity_collision__' : EXPECTED.production,
          role: 'Sumber resmi', client: productionClient,
        })
      : Promise.resolve({
          status: {
            role: 'Sumber resmi', configured: false, identity: 'unknown', reachable: 'unknown',
            inspector: 'not_checked', checkedAt: new Date().toISOString(), elapsedMs: 0,
            errorCode: 'CONFIG_MISSING',
          } as EnvironmentStatus,
          snapshot: null,
        }),
    testClient
      ? inspectEnvironment({
          url: testUrl, key: testKey, expectedRef: sameProject ? '__identity_collision__' : EXPECTED.test,
          role: 'Lingkungan standby', client: testClient,
        })
      : Promise.resolve({
          status: {
            role: 'Lingkungan standby', configured: Boolean(testUrl && testKey), identity: 'unknown', reachable: 'unknown',
            inspector: 'not_checked', checkedAt: new Date().toISOString(), elapsedMs: 0,
            errorCode: testUrl && testKey ? 'INVALID_SUPABASE_URL' : 'CONFIG_MISSING',
          } as EnvironmentStatus,
          snapshot: null,
        }),
  ])

  if (sameProject) {
    production.status.identity = 'mismatch'
    test.status.identity = 'mismatch'
    production.status.errorCode = 'PROJECT_ID_COLLISION'
    test.status.errorCode = 'PROJECT_ID_COLLISION'
    production.snapshot = null
    test.snapshot = null
  }

  const [productionOutbox, testOutbox] = await Promise.all([
    productionClient ? inspectOutbox(productionClient) : Promise.resolve({ status: null, error: 'CONFIG_MISSING' }),
    testClient ? inspectOutbox(testClient) : Promise.resolve({ status: null, error: 'CONFIG_MISSING' }),
  ])

  const canCompare = !sameProject && production.snapshot !== null && test.snapshot !== null
  const comparison = canCompare
    ? compareSnapshots(production.snapshot!, test.snapshot!)
    : null

  return NextResponse.json({
    success: true,
    checkedAt: new Date().toISOString(),
    environments: {
      production: production.status,
      test: test.status,
    },
    identityCollision: sameProject,
    outbox: {
      production: productionOutbox.status,
      test: testOutbox.status,
      errors: {
        production: productionOutbox.error,
        test: testOutbox.error,
      },
    },
    comparison: comparison
      ? { status: 'compared', ...comparison }
      : { status: 'not_compared', reason: sameProject ? 'PROJECT_ID_COLLISION' : 'ONE_OR_MORE_INSPECTORS_NOT_READY' },
    coverage: {
      databaseStructure: canCompare ? 'compared' : 'not_compared',
      securityMetadata: canCompare ? 'compared' : 'not_compared',
      storageConfiguration: 'not_compared',
      scheduledJobs: 'not_compared',
      migrationHistory: 'not_compared',
    },
    mode: 'read-only',
  }, { headers: { 'Cache-Control': 'no-store, max-age=0' } })
}
