import { NextResponse } from 'next/server'

export async function GET() {
  return NextResponse.json({
    error: 'Endpoint inspeksi migrasi lama sudah dinonaktifkan.',
    message: 'Gunakan panel pemulihan di /maintenance.',
    replacement: '/api/runtime/inspect',
  }, {
    status: 410,
    headers: { 'Cache-Control': 'no-store, max-age=0' },
  })
}
