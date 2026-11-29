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
  if v_role is distinct from 'service_role' then
    raise exception 'Trusted server access required.';
  end if;
  if p_max_violations is null or p_max_violations < 1 or p_max_violations > 50 then
    raise exception 'Batas pelanggaran harus antara 1 dan 50.';
  end if;

  perform 1 from public.profiles
  where id = p_actor_id and role in ('admin', 'teacher');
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
    'enabled', p_enabled,
    'requireFullscreen', p_require_fullscreen,
    'maxViolations', p_max_violations
  );

  if v_previous = v_next then
    return jsonb_build_object('success', true, 'changed', false, 'version', v_version,
      'paused_sessions', 0, 'affected_sessions', 0);
  end if;

  select count(*)::integer into v_session_count
  from public.exam_sessions where exam_id = p_exam_id;

  if v_session_count > 0 and v_reason is null then
    raise exception 'Alasan perubahan wajib diisi setelah sesi peserta dibuat.';
  end if;

  if p_enabled and exists (
    select 1 from public.exam_sessions
    where exam_id = p_exam_id and status = 'ongoing'
      and coalesce(proctor_violation_count, 0) >= p_max_violations
  ) and p_max_violations < coalesce(v_exam.proctor_max_violations, 3) then
    raise exception 'Batas baru lebih rendah daripada pelanggaran yang sudah dimiliki siswa aktif. Jeda dan periksa sesi terdampak terlebih dahulu.';
  end if;

  perform set_config('app.allow_proctor_settings_change', 'on', true);

  -- Emergency mass-pause is restricted to the supervised MAIN sitting only.
  -- PRE_EXAM, MAKEUP, and legacy/unclassified sessions are deliberately excluded.
  if coalesce(p_pause_sessions, false) then
    update public.exam_sessions s
    set status = 'paused'
    where s.exam_id = p_exam_id
      and s.status = 'ongoing'
      and (
        exists (
          select 1
          from private.exam_sitting_groups g
          where g.id = s.sitting_group_id
            and g.exam_id = s.exam_id
            and g.group_type = 'MAIN'
        )
        or (
          s.sitting_group_id is null
          and s.sitting_label = 'Sesi Utama'
        )
      );
    get diagnostics v_paused_count = row_count;
  end if;

  update public.exams
  set proctor_enabled = p_enabled,
      proctor_require_fullscreen = p_require_fullscreen,
      proctor_max_violations = p_max_violations,
      proctor_settings_version = v_version + 1
  where id = p_exam_id;

  insert into public.exam_proctor_changes(
    exam_id, changed_by, version, reason, previous_settings, new_settings,
    paused_sessions, affected_sessions
  ) values (
    p_exam_id, p_actor_id, v_version + 1,
    coalesce(v_reason, 'Pengaturan awal sebelum ujian dimulai'),
    v_previous, v_next, v_paused_count, v_session_count
  );

  return jsonb_build_object(
    'success', true, 'changed', true, 'version', v_version + 1,
    'paused_sessions', v_paused_count, 'affected_sessions', v_session_count,
    'settings', v_next
  );
end;
$function$;
