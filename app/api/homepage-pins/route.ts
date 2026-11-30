import { NextResponse } from 'next/server'
import {
  createHomepagePinsAdminClient,
  getPublicPinOrder,
} from '@/lib/homepage-pins/server'
import { HOMEPAGE_SURFACES, type HomepageSurface } from '@/lib/homepage-pins/types'

// Pin metadata is intentionally served through this filtered endpoint.
// The underlying table remains inaccessible to anon/authenticated roles.
export const dynamic = 'force-dynamic'
export const revalidate = 0

function jsonError(message: string, status: number) {
  return NextResponse.json(
    { error: message, pins: [] },
    {
      status,
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    },
  )
}

export async function GET(request: Request) {
  const surface = new URL(request.url).searchParams.get('surface')

  if (!surface || !HOMEPAGE_SURFACES.includes(surface as HomepageSurface)) {
    return jsonError('Permukaan konten tidak valid.', 400)
  }

  try {
    const adminClient = createHomepagePinsAdminClient()
    const pins = await getPublicPinOrder(adminClient, surface as HomepageSurface)

    return NextResponse.json(
      { surface, pins },
      {
        headers: {
          'Cache-Control': 'no-store, max-age=0',
          Vary: 'Accept-Encoding',
        },
      },
    )
  } catch (error) {
    console.error('Gagal memuat prioritas konten publik:', error)
    return jsonError('Prioritas konten belum dapat dimuat.', 500)
  }
}
