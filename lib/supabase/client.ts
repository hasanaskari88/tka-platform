import { createBrowserClient } from '@supabase/ssr'

type BrowserRuntimeConfig = { target: 'prod' | 'test'; url: string; anonKey: string }

declare global {
  interface Window { __TKA_SUPABASE_CONFIG__?: BrowserRuntimeConfig }
}

const CONTROL_URL = 'https://tka-runtime-control.tka-platform-control.workers.dev/state'

let cached: { key: string; client: ReturnType<typeof createBrowserClient<any>> } | null = null
let reloadRequested = false

async function guardedSupabaseFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const config = window.__TKA_SUPABASE_CONFIG__
  let state: { maintenance?: unknown; target?: unknown }

  try {
    const response = await fetch(CONTROL_URL, {
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    })
    if (!response.ok) throw new Error('Runtime control unavailable')
    state = await response.json()
    if (typeof state.maintenance !== 'boolean' || (state.target !== 'prod' && state.target !== 'test')) {
      throw new Error('Invalid runtime control state')
    }
  } catch {
    return new Response(JSON.stringify({ message: 'Kontrol runtime tidak tersedia; permintaan database dihentikan.' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    })
  }

  // Browser Supabase requests go directly to Supabase, bypassing the Next proxy.
  // Check the Worker before every request so open tabs cannot keep writing to
  // the old database during Maintenance or after a target change.
  if (state.maintenance) {
    return new Response(JSON.stringify({ message: 'Website sedang dalam pemeliharaan.' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    })
  }

  if (!config || state.target !== config.target) {
    if (!reloadRequested) {
      reloadRequested = true
      window.location.reload()
    }
    return new Response(JSON.stringify({ message: 'Target database berubah. Halaman sedang dimuat ulang.' }), {
      status: 409,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    })
  }

  return fetch(input, init)
}

export function createClient() {
  if (typeof window === 'undefined') throw new Error('Browser Supabase client hanya boleh dibuat di browser.')
  const config = window.__TKA_SUPABASE_CONFIG__
  if (!config?.url || !config.anonKey || !['prod', 'test'].includes(config.target)) {
    throw new Error('Konfigurasi Supabase runtime belum tersedia. Muat ulang halaman.')
  }
  const key = config.target + '|' + config.url + '|' + config.anonKey
  if (!cached || cached.key !== key) {
    cached = {
      key,
      client: createBrowserClient<any>(config.url, config.anonKey, {
        global: { fetch: guardedSupabaseFetch },
      }),
    }
  }
  return cached.client
}
