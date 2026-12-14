import { NextResponse } from 'next/server'

export async function PATCH() {
  return NextResponse.json({
    error: 'Endpoint Maintenance berbasis database sudah dinonaktifkan.',
    message: 'Gunakan kontrol Maintenance di /maintenance yang dikelola oleh Cloudflare Worker.',
  }, {
    status: 410,
    headers: { 'Cache-Control': 'no-store, max-age=0' },
  })
}
