CREATE OR REPLACE FUNCTION public.manage_exam_proctor_events(p_exam_id uuid, p_actor_id uuid, p_action text, p_event_ids uuid[] DEFAULT NULL::uuid[], p_reason text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
  select private.manage_exam_proctor_events(p_exam_id,p_actor_id,p_action,p_event_ids,p_reason);
$function$

revoke all on function public.manage_exam_proctor_events(uuid,uuid,text,uuid[],text) from public,anon,authenticated;
grant execute on function public.manage_exam_proctor_events(uuid,uuid,text,uuid[],text) to service_role;
