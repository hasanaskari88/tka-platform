import postgres from "npm:postgres@3.4.5";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
};

const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const databaseUrl = Deno.env.get("SUPABASE_DB_URL") ?? "";

const authClient = createClient(supabaseUrl, anonKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const sql = databaseUrl
  ? postgres(databaseUrl, {
      max: 1,
      idle_timeout: 10,
      connect_timeout: 8,
      max_lifetime: 60,
      prepare: false,
      ssl: "require",
    })
  : null;

function respond(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders });
}

async function getProfile(userId: string) {
  const rows = await sql`
    select id, full_name, username, class_code, avatar_url, xp, level, role
    from public.profiles
    where id = ${userId}::uuid
    limit 1
  `;
  return rows[0] ?? null;
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return respond({ ok: false, error: "Method tidak didukung." }, 405);
  if (!sql || !supabaseUrl || !anonKey) {
    return respond({ ok: false, error: "Jalur alternatif belum memiliki konfigurasi database." }, 503);
  }

  try {
    const authorization = request.headers.get("Authorization") ?? "";
    const token = authorization.replace(/^Bearer\s+/i, "").trim();
    if (!token) return respond({ ok: false, error: "Sesi login tidak ditemukan." }, 401);

    const { data: authData, error: authError } = await authClient.auth.getUser(token);
    const user = authData.user;
    if (authError || !user) return respond({ ok: false, error: "Sesi login tidak valid." }, 401);

    const body = await request.json().catch(() => ({}));
    const resource = body?.resource;

    if (resource === "profile") {
      const profile = await getProfile(user.id);
      return respond({ ok: true, profile });
    }

    if (resource === "admin-access" || resource === "admin-content") {
      const profile = await getProfile(user.id);
      if (!profile || !["admin", "teacher"].includes(String(profile.role))) {
        return respond({ ok: false, error: "Akun ini tidak memiliki hak guru/admin." }, 403);
      }

      if (resource === "admin-access") {
        return respond({ ok: true, authorized: true, profile: { role: profile.role } });
      }

      const [announcements, materials, subtests] = await Promise.all([
        sql`select * from public.announcements order by created_at desc`,
        sql`select * from public.study_materials order by created_at desc`,
        sql`select name from public.subtests order by name asc`,
      ]);

      return respond({
        ok: true,
        announcements,
        materials,
        subtests,
        profile: { full_name: profile.full_name },
      });
    }

    return respond({ ok: false, error: "Jenis pemuatan alternatif tidak dikenal." }, 400);
  } catch (error) {
    console.error("fallback-read failed:", error);
    return respond({ ok: false, error: "Jalur alternatif gagal memuat data. Jalur utama tetap tidak diubah." }, 503);
  }
});
