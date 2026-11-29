create or replace function private.protect_exam_proctor_settings()
returns trigger language plpgsql security definer set search_path=pg_catalog,public,private as $function$
declare request_role text; settings_changed boolean:=false; emergency_change boolean:=false;
begin
 request_role:=coalesce(nullif(current_setting('request.jwt.claim.role',true),''),
  nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'role');
 emergency_change:=coalesce(current_setting('app.allow_proctor_settings_change',true)='on',false);
 if tg_op='INSERT' then
  if request_role is distinct from 'service_role' and (
   coalesce(new.proctor_enabled,false) or new.proctor_require_fullscreen is distinct from true
   or coalesce(new.proctor_max_violations,3)<>3 or coalesce(new.proctor_scope,'MAIN_ONLY')<>'MAIN_ONLY'
   or coalesce(new.proctor_violation_action,'PAUSE_5M')<>'PAUSE_5M') then
   raise exception 'Proctor settings can only be initialized by the trusted server.';
  end if;
  return new;
 end if;
 settings_changed:=old.proctor_enabled is distinct from new.proctor_enabled
  or old.proctor_require_fullscreen is distinct from new.proctor_require_fullscreen
  or old.proctor_max_violations is distinct from new.proctor_max_violations
  or old.proctor_scope is distinct from new.proctor_scope
  or old.proctor_violation_action is distinct from new.proctor_violation_action;
 if settings_changed and exists(select 1 from public.exam_sessions s where s.exam_id=old.id)
  and not (request_role='service_role' and emergency_change) then
  raise exception 'Pengaturan pengawasan terkunci karena sesi peserta sudah dibuat. Gunakan jalur perubahan darurat yang tercatat.';
 end if;
 if request_role is distinct from 'service_role' and settings_changed then
  raise exception 'Proctor settings can only be changed by the trusted server.';
 end if;
 return new;
end; $function$;
revoke all on function private.protect_exam_proctor_settings() from public,anon,authenticated;