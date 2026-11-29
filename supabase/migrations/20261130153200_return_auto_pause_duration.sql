create or replace function public.resume_expired_exam_proctor_pause(p_session_id uuid,p_user_id uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $function$
declare
 v_role text; v_session public.exam_sessions%rowtype; v_now timestamptz:=clock_timestamp();
begin
 v_role:=coalesce(nullif(current_setting('request.jwt.claim.role',true),''),
  nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'role');
 if v_role is distinct from 'service_role' then raise exception 'Trusted server access required.'; end if;
 select * into v_session from public.exam_sessions where id=p_session_id for update;
 if not found or v_session.user_id is distinct from p_user_id then raise exception 'Exam session not found for this participant.'; end if;
 if v_session.status='paused' and coalesce(v_session.proctor_auto_paused,false)
  and v_session.proctor_auto_pause_until is not null and v_session.proctor_auto_pause_until<=v_now then
  update public.exam_sessions set status='ongoing',proctor_auto_paused=false,proctor_auto_pause_until=null,
   proctor_pause_reason=null where id=p_session_id returning paused_duration_seconds into v_session.paused_duration_seconds;
  return jsonb_build_object('resumed',true,'status','ongoing','paused_duration_seconds',coalesce(v_session.paused_duration_seconds,0));
 end if;
 return jsonb_build_object('resumed',false,'status',v_session.status,'pause_until',v_session.proctor_auto_pause_until,
  'paused_duration_seconds',coalesce(v_session.paused_duration_seconds,0));
end; $function$;
revoke all on function public.resume_expired_exam_proctor_pause(uuid,uuid) from public,anon,authenticated;
grant execute on function public.resume_expired_exam_proctor_pause(uuid,uuid) to service_role;