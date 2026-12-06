import type { SupabaseClient } from '@supabase/supabase-js'

export type FallbackReadResource = 'profile' | 'admin-access' | 'admin-content'

export async function invokeFallbackRead<T>(
  supabase: SupabaseClient,
  resource: FallbackReadResource
): Promise<T> {
  const { data, error } = await supabase.functions.invoke('fallback-read', {
    body: { resource },
  })

  if (error) throw error
  if (!data?.ok) {
    throw new Error(data?.error || 'Jalur pemuatan alternatif tidak tersedia.')
  }

  return data as T
}
