import { createServerClient } from '@supabase/ssr'
import { createClient } from '@supabase/supabase-js'
import { NextResponse, type NextRequest } from 'next/server'

const EXEMPT_PATHS = ['/maintenance', '/login', '/auth']

function isExemptPath(pathname: string) {
  return EXEMPT_PATHS.some((path) => pathname === path || pathname.startsWith(path + '/'))
}

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request })
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!url || !key) return response

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
        response = NextResponse.next({ request })
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
        Object.entries(headers || {}).forEach(([name, value]) => response.headers.set(name, value))
      },
    },
  })

  const { data } = await supabase.auth.getClaims()
  const userId = data?.claims?.sub
  const pathname = request.nextUrl.pathname
  if (isExemptPath(pathname)) return response

  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!serviceKey) {
    console.error('Maintenance gate unavailable: service role key is missing.')
    return response
  }

  try {
    const control = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
      global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }) },
    })
    const { data: maintenance, error } = await control
      .from('platform_maintenance_settings')
      .select('enabled, message')
      .eq('id', 'singleton')
      .maybeSingle()

    if (error) throw error
    if (!maintenance?.enabled) return response

    let privileged = false
    if (typeof userId === 'string') {
      const { data: profile, error: profileError } = await control
        .from('profiles').select('role').eq('id', userId).maybeSingle()
      if (profileError) throw profileError
      privileged = profile?.role === 'admin' || profile?.role === 'teacher'
    }
    if (privileged) return response

    if (pathname.startsWith('/api/')) {
      return NextResponse.json(
        { error: 'maintenance', message: maintenance.message || 'Website sedang dalam pemeliharaan.' },
        { status: 503, headers: { 'Cache-Control': 'no-store, max-age=0' } }
      )
    }

    const destination = request.nextUrl.clone()
    destination.pathname = '/maintenance'
    destination.search = ''
    return NextResponse.redirect(destination, {
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    })
  } catch (error) {
    // Fail open if the control database is temporarily unavailable; avoid a site-wide lockout.
    console.error('Maintenance gate check failed; request allowed:', error)
    return response
  }
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|woff2?)$).*)',
  ],
}
