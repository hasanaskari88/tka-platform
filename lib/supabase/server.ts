import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { getSupabaseRuntimeConfig } from './runtime-config'

export async function createClient() {
  const cookieStore = await cookies()
  const config = await getSupabaseRuntimeConfig()
  return createServerClient(config.url, config.anonKey, {
    cookies: {
      getAll() { return cookieStore.getAll() },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options))
        } catch {
          // Cookie writes are unavailable in some Server Component contexts.
        }
      },
    },
  })
}