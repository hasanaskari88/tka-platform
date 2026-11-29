alter table public.exams
  add column if not exists proctor_settings_version integer not null default 1;

create table if not exists public.exam_proctor_changes (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams(id) on delete cascade,
  changed_by uuid references public.profiles(id) on delete set null,
  version integer not null,
  reason text not null,
  previous_settings jsonb not null,
  new_settings jsonb not null,
  paused_sessions integer not null default 0,
  affected_sessions integer not null default 0,
  created_at timestamptz not null default now(),
  unique (exam_id, version)
);

alter table public.exam_proctor_changes enable row level security;
revoke all on public.exam_proctor_changes from public, anon, authenticated;
grant select, insert on public.exam_proctor_changes to service_role;

create or replace function private.protect_exam_proctor_settings()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $function$
declare
  request_role text;
  settings_changed boolean := false;
  emergency_change boolean := false;
begin
  request_role := coalesce(
    nullif(current_setting('request.jwt.claim.role', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'
  );
  emergency_change := current_setting('app.allow_proctor_settings_change', true) = 'on';

  if tg_op = 'INSERT' then
    if request_role is distinct from 'service_role' and (
      coalesce(new.proctor_enabled, false)
      or new.proctor_require_fullscreen is distinct from true
      or coalesce(new.proctor_max_violations, 3) <> 3
    ) then
      raise exception 'Proctor settings can only be initialized by the trusted server.';
    end if;
    return new;
  end if;

  settings_changed :=
    old.proctor_enabled is distinct from new.proctor_enabled
    or old.proctor_require_fullscreen is distinct from new.proctor_require_fullscreen
    or old.proctor_max_violations is distinct from new.proctor_max_violations;

  if settings_changed and exists (
    select 1 from public.exam_sessions s where s.exam_id = old.id
  ) and not (request_role = 'service_role' and emergency_change) then
    raise exception 'Pengaturan pengawasan terkunci karena sesi peserta sudah dibuat. Gunakan jalur perubahan darurat yang tercatat.';
  end if;

  if request_role is distinct from 'service_role' and settings_changed then
    raise exception 'Proctor settings can only be changed by the trusted server.';
  end if;
  return new;
end;
$function$;
revoke all on function private.protect_exam_proctor_settings() from public, anon, authenticated;

create or replace function public.apply_exam_proctor_settings(
  p_exam_id uuid, p_actor_id uuid, p_enabled boolean, p_require_fullscreen boolean,
  p_max_violations integer, p_reason text, p_pause_sessions boolean, p_expected_version integer
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $function$
declare
  v_role text;
  v_exam public.exams%rowtype;
  v_previous jsonb;
  v_next jsonb;
  v_version integer;
  v_session_count integer := 0;
  v_paused_count integer := 0;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  v_role := coalesce(
    nullif(current_setting('request.jwt.claim.role', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'
  );
  if v_role is distinct from 'service_role' then raise exception 'Trusted server access required.'; end if;
  if p_max_violations is null or p_max_violations < 1 or p_max_violations > 50 then
    raise exception 'Batas pelanggaran harus antara 1 dan 50.';
  end if;
  perform 1 from public.profiles where id = p_actor_id and role in ('admin', 'teacher');
  if not found then raise exception 'Aktor tidak memiliki hak guru/admin.'; end if;

  select * into v_exam from public.exams where id = p_exam_id for update;
  if not found then raise exception 'Paket ujian tidak ditemukan.'; end if;
  v_version := greatest(1, coalesce(v_exam.proctor_settings_version, 1));
  if p_expected_version is not null and p_expected_version <> v_version then
    raise exception 'Konfigurasi telah diubah oleh guru lain. Muat ulang sebelum menyimpan perubahan.';
  end if;

  v_previous := jsonb_build_object(
    'enabled', coalesce(v_exam.proctor_enabled, false),
    'requireFullscreen', coalesce(v_exam.proctor_require_fullscreen, true),
    'maxViolations', coalesce(v_exam.proctor_max_violations, 3)
  );
  v_next := jsonb_build_object(
    'enabled', p_enabled, 'requireFullscreen', p_require_fullscreen, 'maxViolations', p_max_violations
  );
  if v_previous = v_next then
    return jsonb_build_object('success', true, 'changed', false, 'version', v_version,
      'paused_sessions', 0, 'affected_sessions', 0);
  end if;

  select count(*)::integer into v_session_count from public.exam_sessions where exam_id = p_exam_id;
  if v_session_count > 0 and v_reason is null then
    raise exception 'Alasan perubahan wajib diisi setelah sesi peserta dibuat.';
  end if;
  if p_enabled and p_max_violations < coalesce(v_exam.proctor_max_violations, 3) and exists (
    select 1 from public.exam_sessions
    where exam_id = p_exam_id and status = 'ongoing'
      and coalesce(proctor_violation_count, 0) >= p_max_violations
  ) then
    raise exception 'Batas baru lebih rendah daripada pelanggaran yang sudah dimiliki siswa aktif. Jeda dan periksa sesi terdampak terlebih dahulu.';
  end if;

  perform set_config('app.allow_proctor_settings_change', 'on', true);
  if coalesce(p_pause_sessions, false) then
    update public.exam_sessions set status = 'paused'
    where exam_id = p_exam_id and status = 'ongoing';
    get diagnostics v_paused_count = row_count;
  end if;

  update public.exams
  set proctor_enabled = p_enabled,
      proctor_require_fullscreen = p_require_fullscreen,
      proctor_max_violations = p_max_violations,
      proctor_settings_version = v_version + 1
  where id = p_exam_id;

  insert into public.exam_proctor_changes(
    exam_id, changed_by, version, reason, previous_settings, new_settings, paused_sessions, affected_sessions
  ) values (
    p_exam_id, p_actor_id, v_version + 1,
    coalesce(v_reason, 'Pengaturan awal sebelum ujian dimulai'),
    v_previous, v_next, v_paused_count, v_session_count
  );
  return jsonb_build_object(
    'success', true, 'changed', true, 'version', v_version + 1,
    'paused_sessions', v_paused_count, 'affected_sessions', v_session_count, 'settings', v_next
  );
end;
$function$;
revoke all on function public.apply_exam_proctor_settings(uuid,uuid,boolean,boolean,integer,text,boolean,integer)
  from public, anon, authenticated;
grant execute on function public.apply_exam_proctor_settings(uuid,uuid,boolean,boolean,integer,text,boolean,integer)
  to service_role;
