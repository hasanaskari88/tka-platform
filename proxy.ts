import { NextResponse, type NextRequest } from 'next/server'

const CONTROL_URL = 'https://tka-runtime-control.tka-platform-control.workers.dev/state'

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname
  if (pathname === '/maintenance' || pathname.startsWith('/maintenance/')) {
    return NextResponse.next()
  }

  try {
    const controlResponse = await fetch(CONTROL_URL, { cache: 'no-store' })
    if (!controlResponse.ok) throw new Error('Runtime control returned non-OK')
    const state = await controlResponse.json() as { maintenance?: unknown; target?: unknown }
    if (typeof state.maintenance !== 'boolean' || (state.target !== 'prod' && state.target !== 'test')) {
      throw new Error('Invalid runtime control state')
    }
    if (!state.maintenance) return NextResponse.next()
  } catch (error) {
    console.error('Runtime control unavailable; blocking request:', error)
  }

  if (pathname.startsWith('/api/')) {
    return NextResponse.json(
      { error: 'maintenance', message: 'Website sedang dalam pemeliharaan atau kontrol runtime tidak tersedia.' },
      { status: 503, headers: { 'Cache-Control': 'no-store, max-age=0' } }
    )
  }
  const destination = request.nextUrl.clone()
  destination.pathname = '/maintenance'
  destination.search = ''
  return NextResponse.redirect(destination, {
    headers: { 'Cache-Control': 'no-store, max-age=0' },
  })
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|woff2?)$).*)',
  ],
}
