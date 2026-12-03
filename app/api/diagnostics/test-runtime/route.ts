import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const EXPECTED_TEST_HOST = 'wpwlnfnpxybspkobconj.supabase.co'

function response(
  body: {
    ok: boolean
    environment: 'preview' | 'blocked'
    project: 'test' | 'unknown'
    serviceRoleKeyMatchesProject: boolean
    reason?: 'not_preview' | 'missing_config' | 'project_mismatch' | 'auth_admin_rejected'
  },
  status = 200
) {
  return NextResponse.json(body, {
    status,
    headers: {
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  })
}

export async function GET() {
  // Endpoint ini hanya boleh berjalan pada deployment Preview.
  if (process.env.VERCEL_ENV !== 'preview') {
    return response(
      {
        ok: false,
        environment: 'blocked',
        project: 'unknown',
        serviceRoleKeyMatchesProject: false,
        reason: 'not_preview',
      },
      404
    )
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !serviceRoleKey) {
    return response(
      {
        ok: false,
        environment: 'preview',
        project: 'unknown',
        serviceRoleKeyMatchesProject: false,
        reason: 'missing_config',
      },
      503
    )
  }

  let hostname = ''

  try {
    hostname = new URL(supabaseUrl).hostname.toLowerCase()
  } catch {
    hostname = ''
  }

  // Fail closed: jangan pernah mengirim service-role key ke host yang
  // bukan proyek Test yang telah ditetapkan.
  if (hostname !== EXPECTED_TEST_HOST) {
    return response(
      {
        ok: false,
        environment: 'preview',
        project: 'unknown',
        serviceRoleKeyMatchesProject: false,
        reason: 'project_mismatch',
      },
      503
    )
  }

  try {
    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    })

    // Permintaan Auth Admin read-only. Data pengguna tidak dikembalikan
    // atau dicatat; hanya keberhasilan autentikasi service-role yang dipakai.
    const { error } = await admin.auth.admin.listUsers({
      page: 1,
      perPage: 1,
    })

    if (error) {
      return response(
        {
          ok: false,
          environment: 'preview',
          project: 'test',
          serviceRoleKeyMatchesProject: false,
          reason: 'auth_admin_rejected',
        },
        503
      )
    }

    return response({
      ok: true,
      environment: 'preview',
      project: 'test',
      serviceRoleKeyMatchesProject: true,
    })
  } catch {
    return response(
      {
        ok: false,
        environment: 'preview',
        project: 'test',
        serviceRoleKeyMatchesProject: false,
        reason: 'auth_admin_rejected',
      },
      503
    )
  }
}
