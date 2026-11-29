alter table public.exam_proctor_events add column if not exists client_event_id uuid;
create unique index if not exists exam_proctor_events_session_client_event_uidx
  on public.exam_proctor_events(session_id, client_event_id) where client_event_id is not null;

create or replace function public.record_exam_proctor_event(p_session_id uuid,p_user_id uuid,p_event_type text,p_event_id uuid)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public
as $function$
declare
  v_session public.exam_sessions%rowtype;
  v_exam public.exams%rowtype;
  v_existing public.exam_proctor_events%rowtype;
  v_now timestamptz := clock_timestamp();
  v_count integer;
  v_limit integer;
  v_paused boolean := false;
  v_request_role text;
begin
  v_request_role := coalesce(nullif(current_setting('request.jwt.claim.role', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role');
  if v_request_role is distinct from 'service_role' then raise exception 'Trusted server access required.'; end if;
  if p_event_type not in ('tab_hidden','fullscreen_exit') then raise exception 'Invalid proctor event type.'; end if;
  if p_event_id is null then raise exception 'Proctor event ID is required.'; end if;

  select * into v_session from public.exam_sessions where id=p_session_id for update;
  if not found or v_session.user_id is distinct from p_user_id then raise exception 'Exam session not found for this participant.'; end if;

  select * into v_existing from public.exam_proctor_events where session_id=p_session_id and client_event_id=p_event_id;
  if found then
    select * into v_exam from public.exams where id=v_session.exam_id;
    v_limit := greatest(1,least(50,coalesce(v_exam.proctor_max_violations,3)));
    return jsonb_build_object('accepted',true,'duplicate',true,'event_type',v_existing.event_type,
      'violation_count',coalesce(v_session.proctor_violation_count,v_existing.violation_number),
      'max_violations',v_limit,'paused',v_session.status='paused' and coalesce(v_session.proctor_auto_paused,false),
      'status',v_session.status);
  end if;

  if v_session.status <> 'ongoing' then
    return jsonb_build_object('accepted',false,'status',v_session.status,
      'violation_count',coalesce(v_session.proctor_violation_count,0),
      'paused',v_session.status='paused' and coalesce(v_session.proctor_auto_paused,false));
  end if;
  select * into v_exam from public.exams where id=v_session.exam_id;
  if not found or not coalesce(v_exam.proctor_enabled,false) then
    return jsonb_build_object('accepted',false,'status',v_session.status,
      'violation_count',coalesce(v_session.proctor_violation_count,0),'paused',false,'disabled',true);
  end if;

  v_count := coalesce(v_session.proctor_violation_count,0)+1;
  v_limit := greatest(1,least(50,coalesce(v_exam.proctor_max_violations,3)));
  insert into public.exam_proctor_events(session_id,exam_id,user_id,event_type,violation_number,occurred_at,client_event_id)
  values(p_session_id,v_session.exam_id,p_user_id,p_event_type,v_count,v_now,p_event_id);

  if v_count >= v_limit then
    v_paused := true;
    update public.exam_sessions set proctor_violation_count=v_count,proctor_last_violation_at=v_now,
      proctor_auto_paused=true,
      proctor_pause_reason='Batas pelanggaran pengawasan tercapai ('||v_count||'/'||v_limit||'). Menunggu pemeriksaan dan izin admin.',
      status='paused' where id=p_session_id;
  else
    update public.exam_sessions set proctor_violation_count=v_count,proctor_last_violation_at=v_now where id=p_session_id;
  end if;
  return jsonb_build_object('accepted',true,'event_type',p_event_type,'violation_count',v_count,
    'max_violations',v_limit,'paused',v_paused,'status',case when v_paused then 'paused' else 'ongoing' end);
end;
$function$;
revoke all on function public.record_exam_proctor_event(uuid,uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.record_exam_proctor_event(uuid,uuid,text,uuid) to service_role;

create or replace function public.record_exam_proctor_event(p_session_id uuid,p_user_id uuid,p_event_type text)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public
as $function$
begin
  return public.record_exam_proctor_event(p_session_id,p_user_id,p_event_type,gen_random_uuid());
end;
$function$;
revoke all on function public.record_exam_proctor_event(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.record_exam_proctor_event(uuid,uuid,text) to service_role;
