update public.exam_proctor_event_actions set event_snapshot='{}'::jsonb;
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

do $schedule$ begin
 if exists(select 1 from cron.job where jobname='purge-expired-exam-proctor-archives') then perform cron.unschedule('purge-expired-exam-proctor-archives'); end if;
 perform cron.schedule('purge-expired-exam-proctor-archives','*/15 * * * *','select private.purge_expired_exam_proctor_archives();');
end; $schedule$;
