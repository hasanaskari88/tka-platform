import MaintenanceConsole from '@/app/maintenance/console'

export const metadata = {
  title: 'Panel Operator',
  robots: { index: false, follow: false },
}

export default function OperatorMaintenancePage() {
  return <MaintenanceConsole />
}
