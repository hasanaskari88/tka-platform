import { connection } from 'next/server'
import { redirect } from 'next/navigation'
import { requireTrustedAdmin } from '@/lib/supabase/trusted-admin'
import MigrationDashboard from '@/components/admin/MigrationDashboard'

export default async function MigrationDashboardPage() {
  // This dashboard is user-specific and reads live maintenance/control state.
  // Defer authentication and database access until an actual request exists.
  await connection()

  const access = await requireTrustedAdmin()
  if (!access.authorized) {
    if (access.status === 401) redirect('/login')
    redirect('/')
  }

  const [{ data: maintenance }, { data: events }] = await Promise.all([
    access.adminClient.from('platform_maintenance_settings')
      .select('enabled, message, updated_at').eq('id', 'singleton').maybeSingle(),
    access.adminClient.from('platform_control_events')
      .select('id, event_type, result, details, created_at')
      .order('created_at', { ascending: false }).limit(15),
  ])

  const configuredUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || ''
  const activeEnvironment = configuredUrl.includes('wpwlnfnpxybspkobconj')
    ? 'Test'
    : configuredUrl.includes('twjdguiihtettgfwpivg')
      ? 'Production'
      : 'Tidak diketahui'

  return (
    <MigrationDashboard
      initialMaintenance={{
        enabled: maintenance?.enabled ?? false,
        message: maintenance?.message ?? '',
        updatedAt: maintenance?.updated_at ?? null,
      }}
      activeEnvironment={activeEnvironment}
      events={events ?? []}
    />
  )
}
