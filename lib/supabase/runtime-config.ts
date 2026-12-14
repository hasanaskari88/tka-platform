import { headers } from 'next/headers'

export type RuntimeTarget = 'prod' | 'test'
export type BrowserSupabaseConfig = { target: RuntimeTarget; url: string; anonKey: string }
export type SupabaseRuntimeConfig = BrowserSupabaseConfig & { serviceRoleKey: string }

export async function getRuntimeTarget(): Promise<RuntimeTarget> {
  const requestHeaders = await headers()
  return requestHeaders.get('x-tka-db-target') === 'test' ? 'test' : 'prod'
}

function getPublicConfig(target: RuntimeTarget): BrowserSupabaseConfig {
  const url = target === 'test' ? process.env.TEST_SUPABASE_URL : process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = target === 'test' ? process.env.TEST_SUPABASE_ANON_KEY : process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !anonKey) throw new Error('Konfigurasi Supabase publik untuk target ' + target + ' belum lengkap.')
  const expectedRef = target === 'test' ? 'wpwlnfnpxybspkobconj' : 'twjdguiihtettgfwpivg'
  if (new URL(url).hostname.split('.')[0] !== expectedRef) throw new Error('Identitas proyek Supabase tidak sesuai target runtime.')
  return { target, url, anonKey }
}

export async function getBrowserSupabaseRuntimeConfig(): Promise<BrowserSupabaseConfig> {
  return getPublicConfig(await getRuntimeTarget())
}

export async function getSupabaseRuntimeConfig(targetOverride?: RuntimeTarget): Promise<SupabaseRuntimeConfig> {
  const target = targetOverride ?? await getRuntimeTarget()
  const publicConfig = getPublicConfig(target)
  const serviceRoleKey = target === 'test' ? process.env.TEST_SUPABASE_SERVICE_ROLE_KEY : process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!serviceRoleKey) throw new Error('Service-role key untuk target runtime ' + target + ' belum tersedia.')
  return { ...publicConfig, serviceRoleKey }
}