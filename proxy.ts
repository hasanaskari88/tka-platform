import { NextResponse, type NextRequest } from 'next/server'

const CONTROL_URL = 'https://tka-runtime-control.tka-platform-control.workers.dev/state'
const MAINTENANCE_PAGE = '/maintenance'
const OPERATOR_PAGE = '/operator/maintenance'
const OPERATOR_APIS = new Set(['/api/runtime/inspect', '/api/runtime/switch'])

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname

  // Public notice and token-gated operator console are independent of both Supabase projects.
  if (
    pathname === MAINTENANCE_PAGE || pathname.startsWith(MAINTENANCE_PAGE + '/') ||
    pathname === OPERATOR_PAGE || pathname.startsWith(OPERATOR_PAGE + '/')
  ) {
    return NextResponse.next()
  }

  // The old admin migration page depends on Supabase Auth/layout.
  if (pathname === '/admin/migrasi' || pathname.startsWith('/admin/migrasi/')) {
    const destination = request.nextUrl.clone()
    destination.pathname = OPERATOR_PAGE
    destination.search = ''
    return NextResponse.redirect(destination, { headers: { 'Cache-Control': 'no-store, max-age=0' } })
  }

  try {
    const response = await fetch(CONTROL_URL, { cache: 'no-store', signal: AbortSignal.timeout(5000) })
    if (!response.ok) throw new Error('Runtime control returned non-OK')
    const state = await response.json() as { maintenance?: unknown; target?: unknown }
    if (typeof state.maintenance !== 'boolean' || (state.target !== 'prod' && state.target !== 'test')) {
      throw new Error('Invalid runtime control state')
    }

    if (state.maintenance && !OPERATOR_APIS.has(pathname)) {
      if (pathname.startsWith('/api/')) {
        return NextResponse.json(
          { error: 'maintenance', message: 'Website sedang dalam pemeliharaan.' },
          { status: 503, headers: { 'Cache-Control': 'no-store, max-age=0' } }
        )
      }
      const destination = request.nextUrl.clone()
      destination.pathname = MAINTENANCE_PAGE
      destination.search = ''
      return NextResponse.redirect(destination, { headers: { 'Cache-Control': 'no-store, max-age=0' } })
    }

    // Discard any client-supplied routing headers; only Worker state is trusted.
    const forwarded = new Headers(request.headers)
    forwarded.delete('x-tka-db-target')
    forwarded.delete('x-tka-maintenance')
    forwarded.set('x-tka-db-target', state.target)
    forwarded.set('x-tka-maintenance', state.maintenance ? '1' : '0')
    return NextResponse.next({ request: { headers: forwarded } })
  } catch (error) {
    console.error('Runtime control unavailable; blocking request:', error)
    if (pathname.startsWith('/api/')) {
      return NextResponse.json(
        { error: 'runtime_control_unavailable', message: 'Kontrol runtime tidak tersedia.' },
        { status: 503, headers: { 'Cache-Control': 'no-store, max-age=0' } }
      )
    }
    const destination = request.nextUrl.clone()
    destination.pathname = MAINTENANCE_PAGE
    destination.search = ''
    return NextResponse.redirect(destination, { headers: { 'Cache-Control': 'no-store, max-age=0' } })
  }
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|woff2?)$).*)',
  ],
}