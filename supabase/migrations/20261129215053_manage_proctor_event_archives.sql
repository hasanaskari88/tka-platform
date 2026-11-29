-- Restrict proctor violations to tab switching; add teacher-managed 30-day archives.
alter table public.exam_proctor_events add column if not exists archived_at timestamptz,
  add column if not exists archived_by uuid references public.profiles(id) on delete set null;
create index if not exists idx_exam_proctor_events_active on public.exam_proctor_events(exam_id,occurred_at desc)
  where archived_at is null and event_type='tab_hidden';
create index if not exists idx_exam_proctor_events_archived on public.exam_proctor_events(exam_id,archived_at desc)
  where archived_at is not null;
create table if not exists public.exam_proctor_event_actions(
  id uuid primary key default gen_random_uuid(),exam_id uuid not null,event_id uuid not null,
  session_id uuid not null,user_id uuid not null,
  action text not null check(action in ('archived','restored','deleted','bulk_deleted','auto_deleted')),
  actor_id uuid,reason text,event_snapshot jsonb not null default '{}'::jsonb,created_at timestamptz not null default now()
);
create index if not exists idx_exam_proctor_event_actions_exam_created on public.exam_proctor_event_actions(exam_id,created_at desc);
alter table public.exam_proctor_event_actions enable row level security;
revoke all on public.exam_proctor_event_actions from public,anon,authenticated;
grant select,insert on public.exam_proctor_event_actions to service_role;
update public.exam_proctor_events set archived_at=clock_timestamp(),archived_by=null where event_type='fullscreen_exit' and archived_at is null;
with ranked as(select id,row_number() over(partition by session_id order by occurred_at,id)::integer as new_number
  from public.exam_proctor_events where event_type='tab_hidden')
update public.exam_proctor_events e set violation_number=r.new_number from ranked r
where e.id=r.id and e.violation_number is distinct from r.new_number;
select set_config('request.jwt.claim.role','service_role',true);
select set_config('app.allow_proctor_settings_change','on',true);
with totals as(select session_id,count(*)::integer as cnt,max(occurred_at) as last_at from public.exam_proctor_events
  where event_type='tab_hidden' and archived_at is null group by session_id),
latest as(select distinct on(session_id) session_id,event_type from public.exam_proctor_events order by session_id,occurred_at desc,id desc)
update public.exam_sessions s set proctor_violation_count=coalesce(t.cnt,0),proctor_last_violation_at=t.last_at,
 status=case when s.status='paused' and s.proctor_auto_paused and l.event_type='fullscreen_exit' then 'ongoing'::public.exam_status else s.status end,
 proctor_auto_paused=case when s.status='paused' and s.proctor_auto_paused and l.event_type='fullscreen_exit' then false else s.proctor_auto_paused end,
 proctor_auto_pause_until=case when s.status='paused' and s.proctor_auto_paused and l.event_type='fullscreen_exit' then null else s.proctor_auto_pause_until end,
 proctor_pause_reason=case when s.status='paused' and s.proctor_auto_paused and l.event_type='fullscreen_exit' then null else s.proctor_pause_reason end
from (select id from public.exam_sessions) all_s left join totals t on t.session_id=all_s.id left join latest l on l.session_id=all_s.id
where s.id=all_s.id and (s.proctor_violation_count is distinct from coalesce(t.cnt,0) or s.proctor_last_violation_at is distinct from t.last_at
 or (s.status='paused' and s.proctor_auto_paused and l.event_type='fullscreen_exit'));
update public.exams set proctor_require_fullscreen=false where proctor_require_fullscreen is distinct from false;
CREATE OR REPLACE FUNCTION public.record_exam_proctor_event(p_session_id uuid, p_user_id uuid, p_event_type text, p_event_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare
  v_session public.exam_sessions%rowtype;
  v_exam public.exams%rowtype;
  v_existing public.exam_proctor_events%rowtype;
  v_now timestamptz := clock_timestamp();
  v_count integer;
  v_limit integer;
  v_paused boolean := false;
  v_request_role text;
  v_in_scope boolean := false;
begin
  v_request_role := coalesce(
    nullif(current_setting('request.jwt.claim.role', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'
  );
  if v_request_role is distinct from 'service_role' then
    raise exception 'Trusted server access required.';
  end if;
  if p_event_type <> 'tab_hidden' then
    raise exception 'Only tab switching events are counted as proctor violations.';
  end if;
  if p_event_id is null then raise exception 'Proctor event ID is required.'; end if;

  select * into v_session from public.exam_sessions where id = p_session_id for update;
  if not found or v_session.user_id is distinct from p_user_id then
    raise exception 'Exam session not found for this participant.';
  end if;
  select * into v_exam from public.exams where id = v_session.exam_id;
  if not found then raise exception 'Exam not found.'; end if;

  v_in_scope := coalesce(v_exam.proctor_scope, 'MAIN_ONLY') = 'ALL'
    or (
      coalesce(v_exam.proctor_scope, 'MAIN_ONLY') = 'MAIN_ONLY'
      and (
        exists (
          select 1 from private.exam_sitting_groups g
          where g.id = v_session.sitting_group_id
            and g.exam_id = v_session.exam_id
            and g.group_type = 'MAIN'
        )
        or (v_session.sitting_group_id is null and v_session.sitting_label = 'Sesi Utama')
      )
    );

  select * into v_existing from public.exam_proctor_events
  where session_id = p_session_id and client_event_id = p_event_id;
  if found then
    v_limit := greatest(1, least(50, coalesce(v_exam.proctor_max_violations, 3)));
    return jsonb_build_object(
      'accepted', true, 'duplicate', true, 'event_type', v_existing.event_type,
      'violation_count', coalesce(v_session.proctor_violation_count, v_existing.violation_number),
      'max_violations', v_limit,
      'paused', v_session.status = 'paused' and coalesce(v_session.proctor_auto_paused, false),
      'pause_until', v_session.proctor_auto_pause_until, 'status', v_session.status
    );
  end if;

  if not v_in_scope then
    return jsonb_build_object('accepted', false, 'out_of_scope', true, 'status', v_session.status,
      'violation_count', coalesce(v_session.proctor_violation_count, 0), 'paused', false);
  end if;
  if v_session.status <> 'ongoing' then
    return jsonb_build_object('accepted', false, 'status', v_session.status,
      'violation_count', coalesce(v_session.proctor_violation_count, 0),
      'paused', v_session.status = 'paused' and coalesce(v_session.proctor_auto_paused, false),
      'pause_until', v_session.proctor_auto_pause_until);
  end if;
  if not coalesce(v_exam.proctor_enabled, false) then
    return jsonb_build_object('accepted', false, 'status', v_session.status,
      'violation_count', coalesce(v_session.proctor_violation_count, 0), 'paused', false, 'disabled', true);
  end if;

  v_count := coalesce(v_session.proctor_violation_count, 0) + 1;
  v_limit := greatest(1, least(50, coalesce(v_exam.proctor_max_violations, 3)));
  insert into public.exam_proctor_events(session_id, exam_id, user_id, event_type, violation_number, occurred_at, client_event_id)
  values (p_session_id, v_session.exam_id, p_user_id, 'tab_hidden', v_count, v_now, p_event_id);

  if v_count >= v_limit and coalesce(v_exam.proctor_violation_action, 'PAUSE_5M') = 'PAUSE_5M' then
    v_paused := true;
    update public.exam_sessions
    set proctor_violation_count = v_count,
        proctor_last_violation_at = v_now,
        proctor_auto_paused = true,
        proctor_auto_pause_until = v_now + interval '5 minutes',
        proctor_pause_reason = 'Batas pelanggaran perpindahan tab/aplikasi tercapai (' || v_count || '/' || v_limit || '). Jeda otomatis berakhir dalam 5 menit.',
        status = 'paused'
    where id = p_session_id;
  else
    update public.exam_sessions
    set proctor_violation_count = v_count, proctor_last_violation_at = v_now
    where id = p_session_id;
  end if;

  return jsonb_build_object(
    'accepted', true, 'event_type', 'tab_hidden', 'violation_count', v_count,
    'max_violations', v_limit, 'paused', v_paused,
    'pause_until', case when v_paused then v_now + interval '5 minutes' else null end,
    'status', case when v_paused then 'paused' else 'ongoing' end
  );
end;
$function$

revoke all on function public.record_exam_proctor_event(uuid,uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.record_exam_proctor_event(uuid,uuid,text,uuid) to service_role;
CREATE OR REPLACE FUNCTION private.manage_exam_proctor_events(p_exam_id uuid, p_actor_id uuid, p_action text, p_event_ids uuid[] DEFAULT NULL::uuid[], p_reason text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare
  v_event public.exam_proctor_events%rowtype;
  v_count integer := 0;
  v_role text;
begin
  v_role := coalesce(nullif(current_setting('request.jwt.claim.role', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role');
  if v_role is distinct from 'service_role' then raise exception 'Trusted server access required.'; end if;
  perform 1 from public.profiles where id=p_actor_id and role in ('admin','teacher');
  if not found then raise exception 'Aktor tidak memiliki hak guru/admin.'; end if;
  if p_action not in ('archive','restore','delete','delete_all_archived') then
    raise exception 'Tindakan pengelolaan catatan tidak valid.';
  end if;
  if p_action <> 'delete_all_archived' and (coalesce(cardinality(p_event_ids),0)=0 or cardinality(p_event_ids)>500) then
    raise exception 'Pilih maksimal 500 catatan untuk dikelola.';
  end if;

  for v_event in
    select * from public.exam_proctor_events
    where exam_id=p_exam_id and (
      (p_action='delete_all_archived' and archived_at is not null)
      or (p_action<>'delete_all_archived' and id=any(coalesce(p_event_ids,array[]::uuid[])))
    )
    order by occurred_at,id for update
  loop
    if p_action='archive' and v_event.archived_at is null and v_event.event_type='tab_hidden' then
      update public.exam_proctor_events set archived_at=clock_timestamp(),archived_by=p_actor_id where id=v_event.id;
      insert into public.exam_proctor_event_actions(exam_id,event_id,session_id,user_id,action,actor_id,reason,event_snapshot)
      values(p_exam_id,v_event.id,v_event.session_id,v_event.user_id,'archived',p_actor_id,
        nullif(btrim(coalesce(p_reason,'')),''),'{}'::jsonb);
      v_count:=v_count+1;
    elsif p_action='restore' and v_event.archived_at is not null and v_event.event_type='tab_hidden' then
      update public.exam_proctor_events set archived_at=null,archived_by=null where id=v_event.id;
      insert into public.exam_proctor_event_actions(exam_id,event_id,session_id,user_id,action,actor_id,reason,event_snapshot)
      values(p_exam_id,v_event.id,v_event.session_id,v_event.user_id,'restored',p_actor_id,
        nullif(btrim(coalesce(p_reason,'')),''),'{}'::jsonb);
      v_count:=v_count+1;
    elsif p_action in ('delete','delete_all_archived') then
      insert into public.exam_proctor_event_actions(exam_id,event_id,session_id,user_id,action,actor_id,reason,event_snapshot)
      values(p_exam_id,v_event.id,v_event.session_id,v_event.user_id,
        case when p_action='delete_all_archived' then 'bulk_deleted' else 'deleted' end,
        p_actor_id,nullif(btrim(coalesce(p_reason,'')),''),'{}'::jsonb);
      delete from public.exam_proctor_events where id=v_event.id;
      v_count:=v_count+1;
    end if;
  end loop;
  return jsonb_build_object('success',true,'action',p_action,'affected',v_count);
end;
$function$

revoke all on function private.manage_exam_proctor_events(uuid,uuid,text,uuid[],text) from public,anon,authenticated;
grant execute on function private.manage_exam_proctor_events(uuid,uuid,text,uuid[],text) to service_role;
CREATE OR REPLACE FUNCTION private.purge_expired_exam_proctor_archives()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare v_count integer := 0;
begin
  with expired as (
    select * from public.exam_proctor_events
    where archived_at is not null and archived_at <= clock_timestamp() - interval '30 days'
    for update
  ),
  logged as (
    insert into public.exam_proctor_event_actions(exam_id,event_id,session_id,user_id,action,actor_id,reason,event_snapshot)
    select exam_id,id,session_id,user_id,'auto_deleted',null,'Arsip melewati masa simpan 30 hari.','{}'::jsonb
    from expired returning event_id
  )
  delete from public.exam_proctor_events e using logged l where e.id=l.event_id;
  get diagnostics v_count=row_count;
  return v_count;
end;
$function$

revoke all on function private.purge_expired_exam_proctor_archives() from public,anon,authenticated,service_role;
grant execute on function private.purge_expired_exam_proctor_archives() to postgres;
do $schedule$ begin
 if exists(select 1 from cron.job where jobname='purge-expired-exam-proctor-archives') then perform cron.unschedule('purge-expired-exam-proctor-archives'); end if;
 perform cron.schedule('purge-expired-exam-proctor-archives','*/15 * * * *','select private.purge_expired_exam_proctor_archives();');
end; $schedule$;
