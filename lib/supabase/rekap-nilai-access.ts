import { requireTrustedAdmin } from './trusted-admin'

export type RekapNilaiAccess =
  | {
      authorized: true
      adminClient: any
      isGlobalAdmin: true
      assignedClassCodes: string[]
    }
  | {
      authorized: false
      status: 401 | 403 | 503
      error: string
    }

/**
 * Semua akun guru/admin yang lolos verifikasi role admin dapat mengakses
 * seluruh Rekap Nilai. Penugasan kelas hanya dipakai sebagai filter awal.
 * Jika data penugasan gagal dimuat, akses tetap diberikan dengan filter kosong.
 */
export async function getRekapNilaiAccess(): Promise<RekapNilaiAccess> {
  const admin = await requireTrustedAdmin()

  if (!admin.authorized) {
    return {
      authorized: false,
      status: admin.status,
      error: admin.error,
    }
  }

  const { data: assignments, error: assignmentError } = await admin.adminClient
    .from('teacher_signatories')
    .select('class_code')
    .eq('user_id', admin.userId)
    .eq('position', 'class_teacher')
    .eq('is_active', true)

  // Penugasan bukan syarat otorisasi. Kegagalan query hanya menghilangkan
  // filter awal, bukan mengunci guru dari halaman atau data kelas lain.
  const assignedClassCodes: string[] = assignmentError
    ? []
    : Array.from(new Set<string>(
        (assignments || [])
          .map((row: any): string => String(row.class_code || '').trim())
          .filter((classCode: string) => classCode.length > 0)
      ))

  return {
    authorized: true,
    adminClient: admin.adminClient,
    isGlobalAdmin: true,
    assignedClassCodes,
  }
}
