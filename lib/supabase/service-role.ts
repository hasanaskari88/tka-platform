import { createClient } from '@supabase/supabase-js'
import { getSupabaseRuntimeConfig, type RuntimeTarget } from './runtime-config'

export async function createServiceRoleClient(target?: RuntimeTarget) {
  const config = await getSupabaseRuntimeConfig(target)
  return createClient(config.url, config.serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
}