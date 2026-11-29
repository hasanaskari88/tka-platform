-- Proctor scope and automatic five-minute pause policy.
alter table public.exams add column if not exists proctor_scope text not null default 'MAIN_ONLY',
  add column if not exists proctor_violation_action text not null default 'PAUSE_5M';
alter table public.exam_sessions add column if not exists proctor_auto_pause_until timestamptz;

do $constraints$ begin
  if not exists(select 1 from pg_constraint where conname='exams_proctor_scope_check') then
    alter table public.exams add constraint exams_proctor_scope_check check(proctor_scope in ('MAIN_ONLY','ALL'));
  end if;
  if not exists(select 1 from pg_constraint where conname='exams_proctor_violation_action_check') then
    alter table public.exams add constraint exams_proctor_violation_action_check check(proctor_violation_action in ('RECORD_ONLY','PAUSE_5M'));
  end if;
end; $constraints$;

create or replace function private.protect_exam_proctor_fields()
returns trigger language plpgsql set search_path=pg_catalog,public,private as $function$
declare request_role text;
begin
 request_role:=coalesce(nullif(current_setting('request.jwt.claim.role',true),''),
   nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'role');
 if request_role is distinct from 'service_role' then
  if tg_op='INSERT' then
   if coalesce(new.proctor_violation_count,0)<>0 or coalesce(new.proctor_auto_paused,false)
    or new.proctor_pause_reason is not null or new.proctor_last_violation_at is not null
    or new.proctor_auto_pause_until is not null then
    raise exception 'Proctor fields can only be initialized by the trusted server.';
   end if;
  else
   if old.status in ('paused','completed') and new.status='ongoing' then
    raise exception 'Only the trusted admin server can resume a paused or completed exam session.';
   end if;
   if old.proctor_violation_count is distinct from new.proctor_violation_count
    or old.proctor_auto_paused is distinct from new.proctor_auto_paused
    or old.proctor_pause_reason is distinct from new.proctor_pause_reason
    or old.proctor_last_violation_at is distinct from new.proctor_last_violation_at
    or old.proctor_auto_pause_until is distinct from new.proctor_auto_pause_until then
    raise exception 'Proctor fields can only be changed by the trusted server.';
   end if;
  end if;
 end if;
 return new;
end; $function$;

drop function if exists public.apply_exam_proctor_settings(uuid,uuid,boolean,boolean,integer,text,boolean,integer);
create function public.apply_exam_proctor_settings(
 p_exam_id uuid,p_actor_id uuid,p_enabled boolean,p_require_fullscreen boolean,p_max_violations integer,
 p_reason text,p_pause_sessions boolean,p_expected_version integer,p_scope text,p_violation_action text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,private as $function$
declare
 v_role text; v_exam public.exams%rowtype; v_previous jsonb; v_next jsonb;
 v_version integer; v_session_count integer:=0; v_paused_count integer:=0;
 v_reason text:=nullif(btrim(coalesce(p_reason,'')),'');
begin
 v_role:=coalesce(nullif(current_setting('request.jwt.claim.role',true),''),
  nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'role');
 if v_role is distinct from 'service_role' then raise exception 'Trusted server access required.'; end if;
 if p_max_violations is null or p_max_violations<1 or p_max_violations>50 then raise exception 'Batas pelanggaran harus antara 1 dan 50.'; end if;
 if p_scope not in ('MAIN_ONLY','ALL') then raise exception 'Cakupan pengawasan tidak valid.'; end if;
 if p_violation_action not in ('RECORD_ONLY','PAUSE_5M') then raise exception 'Tindakan pelanggaran tidak valid.'; end if;
 perform 1 from public.profiles where id=p_actor_id and role in ('admin','teacher');
 if not found then raise exception 'Aktor tidak memiliki hak guru/admin.'; end if;
 select * into v_exam from public.exams where id=p_exam_id for update;
 if not found then raise exception 'Paket ujian tidak ditemukan.'; end if;
 v_version:=greatest(1,coalesce(v_exam.proctor_settings_version,1));
 if p_expected_version is not null and p_expected_version<>v_version then
  raise exception 'Konfigurasi telah diubah oleh guru lain. Muat ulang sebelum menyimpan perubahan.';
 end if;
 v_previous:=jsonb_build_object('enabled',coalesce(v_exam.proctor_enabled,false),
  'requireFullscreen',coalesce(v_exam.proctor_require_fullscreen,true),
  'maxViolations',coalesce(v_exam.proctor_max_violations,3),
  'scope',coalesce(v_exam.proctor_scope,'MAIN_ONLY'),
  'violationAction',coalesce(v_exam.proctor_violation_action,'PAUSE_5M'));
 v_next:=jsonb_build_object('enabled',p_enabled,'requireFullscreen',p_require_fullscreen,
  'maxViolations',p_max_violations,'scope',p_scope,'violationAction',p_violation_action);
 if v_previous=v_next then return jsonb_build_object('success',true,'changed',false,'version',v_version,'paused_sessions',0,'affected_sessions',0); end if;
 select count(*)::integer into v_session_count from public.exam_sessions where exam_id=p_exam_id;
 if v_session_count>0 and v_reason is null then raise exception 'Alasan perubahan wajib diisi setelah sesi peserta dibuat.'; end if;
 if p_enabled and exists(select 1 from public.exam_sessions where exam_id=p_exam_id and status='ongoing'
  and coalesce(proctor_violation_count,0)>=p_max_violations)
  and p_max_violations<coalesce(v_exam.proctor_max_violations,3) then
  raise exception 'Batas baru lebih rendah daripada pelanggaran yang sudah dimiliki siswa aktif. Jeda dan periksa sesi terdampak terlebih dahulu.';
 end if;
 perform set_config('app.allow_proctor_settings_change','on',true);
 if coalesce(p_pause_sessions,false) then
  update public.exam_sessions s set status='paused' where s.exam_id=p_exam_id and s.status='ongoing' and (
   exists(select 1 from private.exam_sitting_groups g where g.id=s.sitting_group_id and g.exam_id=s.exam_id and g.group_type='MAIN')
   or (s.sitting_group_id is null and s.sitting_label='Sesi Utama'));
  get diagnostics v_paused_count=row_count;
 end if;
 update public.exams set proctor_enabled=p_enabled,proctor_require_fullscreen=p_require_fullscreen,
  proctor_max_violations=p_max_violations,proctor_scope=p_scope,proctor_violation_action=p_violation_action,
  proctor_settings_version=v_version+1 where id=p_exam_id;
 insert into public.exam_proctor_changes(exam_id,changed_by,version,reason,previous_settings,new_settings,paused_sessions,affected_sessions)
 values(p_exam_id,p_actor_id,v_version+1,coalesce(v_reason,'Pengaturan awal sebelum ujian dimulai'),v_previous,v_next,v_paused_count,v_session_count);
 return jsonb_build_object('success',true,'changed',true,'version',v_version+1,'paused_sessions',v_paused_count,
  'affected_sessions',v_session_count,'settings',v_next);
end; $function$;
revoke all on function public.apply_exam_proctor_settings(uuid,uuid,boolean,boolean,integer,text,boolean,integer,text,text) from public,anon,authenticated;
grant execute on function public.apply_exam_proctor_settings(uuid,uuid,boolean,boolean,integer,text,boolean,integer,text,text) to service_role;

create or replace function public.record_exam_proctor_event(p_session_id uuid,p_user_id uuid,p_event_type text,p_event_id uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,private as $function$
declare
 v_session public.exam_sessions%rowtype; v_exam public.exams%rowtype; v_existing public.exam_proctor_events%rowtype;
 v_now timestamptz:=clock_timestamp(); v_count integer; v_limit integer; v_paused boolean:=false;
 v_request_role text; v_in_scope boolean:=false;
begin
 v_request_role:=coalesce(nullif(current_setting('request.jwt.claim.role',true),''),
  nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'role');
 if v_request_role is distinct from 'service_role' then raise exception 'Trusted server access required.'; end if;
 if p_event_type not in ('tab_hidden','fullscreen_exit') then raise exception 'Invalid proctor event type.'; end if;
 if p_event_id is null then raise exception 'Proctor event ID is required.'; end if;
 select * into v_session from public.exam_sessions where id=p_session_id for update;
 if not found or v_session.user_id is distinct from p_user_id then raise exception 'Exam session not found for this participant.'; end if;
 select * into v_exam from public.exams where id=v_session.exam_id;
 if not found then raise exception 'Exam not found.'; end if;
 v_in_scope:=coalesce(v_exam.proctor_scope,'MAIN_ONLY')='ALL' or
  (coalesce(v_exam.proctor_scope,'MAIN_ONLY')='MAIN_ONLY' and (
   exists(select 1 from private.exam_sitting_groups g where g.id=v_session.sitting_group_id and g.exam_id=v_session.exam_id and g.group_type='MAIN')
   or (v_session.sitting_group_id is null and v_session.sitting_label='Sesi Utama')));
 select * into v_existing from public.exam_proctor_events where session_id=p_session_id and client_event_id=p_event_id;
 if found then
  v_limit:=greatest(1,least(50,coalesce(v_exam.proctor_max_violations,3)));
  return jsonb_build_object('accepted',true,'duplicate',true,'event_type',v_existing.event_type,
   'violation_count',coalesce(v_session.proctor_violation_count,v_existing.violation_number),'max_violations',v_limit,
   'paused',v_session.status='paused' and coalesce(v_session.proctor_auto_paused,false),
   'pause_until',v_session.proctor_auto_pause_until,'status',v_session.status);
 end if;
 if not v_in_scope then return jsonb_build_object('accepted',false,'out_of_scope',true,'status',v_session.status,
  'violation_count',coalesce(v_session.proctor_violation_count,0),'paused',false); end if;
 if v_session.status<>'ongoing' then return jsonb_build_object('accepted',false,'status',v_session.status,
  'violation_count',coalesce(v_session.proctor_violation_count,0),
  'paused',v_session.status='paused' and coalesce(v_session.proctor_auto_paused,false),
  'pause_until',v_session.proctor_auto_pause_until); end if;
 if not coalesce(v_exam.proctor_enabled,false) then return jsonb_build_object('accepted',false,'status',v_session.status,
  'violation_count',coalesce(v_session.proctor_violation_count,0),'paused',false,'disabled',true); end if;
 v_count:=coalesce(v_session.proctor_violation_count,0)+1;
 v_limit:=greatest(1,least(50,coalesce(v_exam.proctor_max_violations,3)));
 insert into public.exam_proctor_events(session_id,exam_id,user_id,event_type,violation_number,occurred_at,client_event_id)
 values(p_session_id,v_session.exam_id,p_user_id,p_event_type,v_count,v_now,p_event_id);
 if v_count>=v_limit and coalesce(v_exam.proctor_violation_action,'PAUSE_5M')='PAUSE_5M' then
  v_paused:=true;
  update public.exam_sessions set proctor_violation_count=v_count,proctor_last_violation_at=v_now,
   proctor_auto_paused=true,proctor_auto_pause_until=v_now+interval '5 minutes',
   proctor_pause_reason='Batas pelanggaran pengawasan tercapai ('||v_count||'/'||v_limit||'). Jeda otomatis berakhir dalam 5 menit.',
   status='paused' where id=p_session_id;
 else
  update public.exam_sessions set proctor_violation_count=v_count,proctor_last_violation_at=v_now where id=p_session_id;
 end if;
 return jsonb_build_object('accepted',true,'event_type',p_event_type,'violation_count',v_count,'max_violations',v_limit,
  'paused',v_paused,'pause_until',case when v_paused then v_now+interval '5 minutes' else null end,
  'status',case when v_paused then 'paused' else 'ongoing' end);
end; $function$;
revoke all on function public.record_exam_proctor_event(uuid,uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.record_exam_proctor_event(uuid,uuid,text,uuid) to service_role;

create or replace function public.resume_expired_exam_proctor_pause(p_session_id uuid,p_user_id uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $function$
declare v_role text; v_session public.exam_sessions%rowtype; v_now timestamptz:=clock_timestamp();
begin
 v_role:=coalesce(nullif(current_setting('request.jwt.claim.role',true),''),
  nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'role');
 if v_role is distinct from 'service_role' then raise exception 'Trusted server access required.'; end if;
 select * into v_session from public.exam_sessions where id=p_session_id for update;
 if not found or v_session.user_id is distinct from p_user_id then raise exception 'Exam session not found for this participant.'; end if;
 if v_session.status='paused' and coalesce(v_session.proctor_auto_paused,false)
  and v_session.proctor_auto_pause_until is not null and v_session.proctor_auto_pause_until<=v_now then
  update public.exam_sessions set status='ongoing',proctor_auto_paused=false,proctor_auto_pause_until=null,
   proctor_pause_reason=null where id=p_session_id;
  return jsonb_build_object('resumed',true,'status','ongoing');
 end if;
 return jsonb_build_object('resumed',false,'status',v_session.status,'pause_until',v_session.proctor_auto_pause_until);
end; $function$;
revoke all on function public.resume_expired_exam_proctor_pause(uuid,uuid) from public,anon,authenticated;
grant execute on function public.resume_expired_exam_proctor_pause(uuid,uuid) to service_role;