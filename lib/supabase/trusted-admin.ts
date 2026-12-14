import type { User } from '@supabase/supabase-js'
import { createClient as createServerSupabaseClient } from '@/lib/supabase/server'
import { createServiceRoleClient } from '@/lib/supabase/service-role'

type TrustedAdminResult =
  | { authorized: true; userId: string; user: User; supabase: Awaited<ReturnType<typeof createServerSupabaseClient>>; adminClient: any }
  | { authorized: false; status: 401 | 403 | 503; error: string }

export async function requireTrustedAdmin(): Promise<TrustedAdminResult> {
  try {
    const supabase = await createServerSupabaseClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) return { authorized: false, status: 401, error: 'Silakan login terlebih dahulu.' }

    const adminClient = await createServiceRoleClient()
    const { data: profile, error: profileError } = await adminClient
      .from('profiles').select('role').eq('id', user.id).maybeSingle()

    if (profileError) {
      console.error('Trusted admin role lookup failed:', profileError)
      return { authorized: false, status: 503, error: 'Status admin belum dapat diverifikasi. Silakan coba kembali.' }
    }
    if (profile?.role !== 'admin' && profile?.role !== 'teacher') {
      return { authorized: false, status: 403, error: 'Akses ditolak. Akun ini tidak memiliki hak guru/admin.' }
    }
    return { authorized: true, userId: user.id, user, supabase, adminClient }
  } catch (error) {
    console.error('Trusted admin runtime configuration failed:', error)
    return { authorized: false, status: 503, error: 'Konfigurasi database runtime belum tersedia.' }
  }
}