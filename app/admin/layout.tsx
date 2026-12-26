'use client'

import { Suspense, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { invokeFallbackRead } from '@/lib/supabase/fallback-read'
import AdminSidebar from '@/components/admin/AdminSidebar'

function AdminLoading() {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center font-sans">
      <div className="w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mb-3"></div>
      <p className="text-slate-600 font-medium text-sm">
        Memeriksa hak akses admin...
      </p>
    </div>
  )
}

function AdminLayoutContent({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const [authorized, setAuthorized] = useState(false)
  const [userRole, setUserRole] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function checkAdminAccess() {
      setLoading(true)
      setAuthorized(false)

      try {
        const supabase = createClient()
        const {
          data: { user },
        } = await supabase.auth.getUser()

        if (!user) {
          router.replace('/login')
          return
        }

        // Halaman admin lainnya tetap menggunakan pemeriksaan role yang lama.
        const { data: profile, error: profileError } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', user.id)
          .single()

        if (profileError) {
          const fallback = await invokeFallbackRead<{ authorized: boolean; profile: { role: string } }>(
            supabase,
            'admin-access'
          )
          if (fallback.authorized) {
            setAuthorized(true)
            return
          }
        }

        if (profile && (profile.role === 'admin' || profile.role === 'teacher')) {
          setUserRole(profile.role)
          setAuthorized(true)
        } else {
          alert('Akses Ditolak: Halaman ini khusus untuk Guru / Admin!')
          router.replace('/')
        }
      } catch (error) {
        console.error('Pemeriksaan akses admin gagal:', error)
        alert('Hak akses gagal diperiksa. Silakan muat ulang halaman.')
        router.replace('/')
      } finally {
        setLoading(false)
      }
    }

    void checkAdminAccess()
  }, [router])

  if (loading) return <AdminLoading />
  if (!authorized) return null

  return (
    <div className="min-h-screen w-full bg-slate-50 md:flex">
      <Suspense fallback={<div className="hidden shrink-0 md:block md:w-64" />}>
        <AdminSidebar showOperatorTools={userRole === 'admin'} />
      </Suspense>
      <main className="min-h-screen min-w-0 flex-1">{children}</main>
    </div>
  )
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<AdminLoading />}>
      <AdminLayoutContent>{children}</AdminLayoutContent>
    </Suspense>
  )
}
