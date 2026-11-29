-- Protect student autosaved notes from being recreated after permanent deletion.
-- Notes belonging to ongoing/paused sessions may be archived, but not permanently deleted.
create or replace function private.manage_exam_session_notes(
  p_exam_id uuid, p_actor_id uuid, p_action text, p_note_ids uuid[] default null, p_reason text default null
) returns jsonb
language plpgsql security definer
set search_path = pg_catalog, public, private
as $function$
declare
  v_role text;
  v_note public.exam_session_notes%rowtype;
  v_count integer := 0;
  v_skipped_active integer := 0;
begin
  v_role := coalesce(nullif(current_setting('request.jwt.claim.role', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role');
  if v_role is distinct from 'service_role' then raise exception 'Trusted server access required.'; end if;
  perform 1 from public.profiles where id = p_actor_id and role in ('admin','teacher');
  if not found then raise exception 'Aktor tidak memiliki hak guru/admin.'; end if;
  if p_action not in ('archive','restore','delete','delete_all_archived') then
    raise exception 'Tindakan catatan siswa tidak valid.';
  end if;
  if p_action <> 'delete_all_archived' and
    (coalesce(cardinality(p_note_ids),0) = 0 or cardinality(p_note_ids) > 500) then
    raise exception 'Pilih minimal satu dan maksimal 500 catatan.';
  end if;

  if p_action = 'delete_all_archived' then
    select count(*)::integer into v_skipped_active
    from public.exam_session_notes n
    join public.exam_sessions s on s.id = n.session_id
    where n.exam_id = p_exam_id and n.archived_at is not null
      and s.status in ('ongoing','paused');
  end if;

  for v_note in
    select * from public.exam_session_notes n
    where n.exam_id = p_exam_id and (
      (p_action = 'delete_all_archived' and n.archived_at is not null
        and not exists (
          select 1 from public.exam_sessions s
          where s.id = n.session_id and s.status in ('ongoing','paused')
        ))
      or (p_action <> 'delete_all_archived' and n.id = any(coalesce(p_note_ids, array[]::uuid[])))
    )
    order by n.updated_at, n.id for update
  loop
    if p_action = 'archive' and v_note.archived_at is null then
      update public.exam_session_notes set archived_at = clock_timestamp(), archived_by = p_actor_id
      where id = v_note.id;
      insert into public.exam_session_note_actions(exam_id,note_id,session_id,user_id,action,actor_id,reason)
      values(p_exam_id,v_note.id,v_note.session_id,v_note.user_id,'archived',p_actor_id,
        nullif(btrim(coalesce(p_reason,'')), ''));
      v_count := v_count + 1;
    elsif p_action = 'restore' and v_note.archived_at is not null then
      update public.exam_session_notes set archived_at = null, archived_by = null where id = v_note.id;
      insert into public.exam_session_note_actions(exam_id,note_id,session_id,user_id,action,actor_id,reason)
      values(p_exam_id,v_note.id,v_note.session_id,v_note.user_id,'restored',p_actor_id,
        nullif(btrim(coalesce(p_reason,'')), ''));
      v_count := v_count + 1;
    elsif p_action = 'delete' then
      if exists (
        select 1 from public.exam_sessions s
        where s.id = v_note.session_id and s.status in ('ongoing','paused')
      ) then
        raise exception 'Catatan dari sesi yang masih berlangsung tidak dapat dihapus permanen. Arsipkan terlebih dahulu atau tunggu sesi selesai.';
      end if;
      insert into public.exam_session_note_actions(exam_id,note_id,session_id,user_id,action,actor_id,reason)
      values(p_exam_id,v_note.id,v_note.session_id,v_note.user_id,'deleted',p_actor_id,
        nullif(btrim(coalesce(p_reason,'')), ''));
      delete from public.exam_session_notes where id = v_note.id;
      v_count := v_count + 1;
    elsif p_action = 'delete_all_archived' then
      insert into public.exam_session_note_actions(exam_id,note_id,session_id,user_id,action,actor_id,reason)
      values(p_exam_id,v_note.id,v_note.session_id,v_note.user_id,'bulk_deleted',p_actor_id,
        nullif(btrim(coalesce(p_reason,'')), ''));
      delete from public.exam_session_notes where id = v_note.id;
      v_count := v_count + 1;
    end if;
  end loop;
  return jsonb_build_object('success',true,'action',p_action,'affected',v_count,'skipped_active',v_skipped_active);
end;
$function$;

revoke all on function private.manage_exam_session_notes(uuid,uuid,text,uuid[],text)
  from public, anon, authenticated, service_role;
grant execute on function private.manage_exam_session_notes(uuid,uuid,text,uuid[],text) to service_role;
