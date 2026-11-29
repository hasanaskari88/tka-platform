-- Add safe archive/restore management for teacher notes and proctor settings history.
-- Management audit rows are append-only and never exposed for destructive editing.

alter table public.exam_session_notes
  add column if not exists archived_at timestamptz,
  add column if not exists archived_by uuid references public.profiles(id) on delete set null;

create index if not exists exam_session_notes_exam_active_idx
  on public.exam_session_notes (exam_id, updated_at desc)
  where archived_at is null and content <> '';
create index if not exists exam_session_notes_exam_archived_idx
  on public.exam_session_notes (exam_id, archived_at desc)
  where archived_at is not null;

create table if not exists public.exam_session_note_actions (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null,
  note_id uuid not null,
  session_id uuid not null,
  user_id uuid not null,
  action text not null check (action in ('archived','restored','deleted','bulk_deleted')),
  actor_id uuid references public.profiles(id) on delete set null,
  reason text,
  created_at timestamptz not null default now()
);
create index if not exists exam_session_note_actions_exam_created_idx
  on public.exam_session_note_actions (exam_id, created_at desc);

alter table public.exam_session_note_actions enable row level security;
revoke all on public.exam_session_note_actions from public, anon, authenticated;
grant select, insert on public.exam_session_note_actions to service_role;

alter table public.exam_proctor_changes
  add column if not exists archived_at timestamptz,
  add column if not exists archived_by uuid references public.profiles(id) on delete set null;

create index if not exists exam_proctor_changes_active_idx
  on public.exam_proctor_changes (exam_id, version desc)
  where archived_at is null;
create index if not exists exam_proctor_changes_archived_idx
  on public.exam_proctor_changes (exam_id, archived_at desc)
  where archived_at is not null;

create table if not exists public.exam_proctor_change_actions (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null,
  change_id uuid not null,
  action text not null check (action in ('archived','restored')),
  actor_id uuid references public.profiles(id) on delete set null,
  reason text,
  created_at timestamptz not null default now()
);
create index if not exists exam_proctor_change_actions_exam_created_idx
  on public.exam_proctor_change_actions (exam_id, created_at desc);

alter table public.exam_proctor_change_actions enable row level security;
revoke all on public.exam_proctor_change_actions from public, anon, authenticated;
grant select, insert on public.exam_proctor_change_actions to service_role;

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

  for v_note in
    select * from public.exam_session_notes
    where exam_id = p_exam_id and (
      (p_action = 'delete_all_archived' and archived_at is not null)
      or (p_action <> 'delete_all_archived' and id = any(coalesce(p_note_ids, array[]::uuid[])))
    )
    order by updated_at, id for update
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
    elsif p_action in ('delete','delete_all_archived') then
      insert into public.exam_session_note_actions(exam_id,note_id,session_id,user_id,action,actor_id,reason)
      values(p_exam_id,v_note.id,v_note.session_id,v_note.user_id,
        case when p_action = 'delete_all_archived' then 'bulk_deleted' else 'deleted' end,
        p_actor_id,nullif(btrim(coalesce(p_reason,'')), ''));
      delete from public.exam_session_notes where id = v_note.id;
      v_count := v_count + 1;
    end if;
  end loop;
  return jsonb_build_object('success',true,'action',p_action,'affected',v_count);
end;
$function$;

revoke all on function private.manage_exam_session_notes(uuid,uuid,text,uuid[],text)
  from public, anon, authenticated, service_role;
grant execute on function private.manage_exam_session_notes(uuid,uuid,text,uuid[],text) to service_role;

create or replace function public.manage_exam_session_notes(
  p_exam_id uuid, p_actor_id uuid, p_action text, p_note_ids uuid[] default null, p_reason text default null
) returns jsonb
language sql security definer
set search_path = pg_catalog, public, private
as $function$
  select private.manage_exam_session_notes(p_exam_id,p_actor_id,p_action,p_note_ids,p_reason);
$function$;
revoke all on function public.manage_exam_session_notes(uuid,uuid,text,uuid[],text)
  from public, anon, authenticated, service_role;
grant execute on function public.manage_exam_session_notes(uuid,uuid,text,uuid[],text) to service_role;

create or replace function private.manage_exam_proctor_changes(
  p_exam_id uuid, p_actor_id uuid, p_action text, p_change_ids uuid[], p_reason text default null
) returns jsonb
language plpgsql security definer
set search_path = pg_catalog, public, private
as $function$
declare
  v_role text;
  v_change public.exam_proctor_changes%rowtype;
  v_count integer := 0;
begin
  v_role := coalesce(nullif(current_setting('request.jwt.claim.role', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role');
  if v_role is distinct from 'service_role' then raise exception 'Trusted server access required.'; end if;
  perform 1 from public.profiles where id = p_actor_id and role in ('admin','teacher');
  if not found then raise exception 'Aktor tidak memiliki hak guru/admin.'; end if;
  if p_action not in ('archive','restore') then raise exception 'Tindakan riwayat pengaturan tidak valid.'; end if;
  if coalesce(cardinality(p_change_ids),0) = 0 or cardinality(p_change_ids) > 500 then
    raise exception 'Pilih minimal satu dan maksimal 500 riwayat.';
  end if;

  for v_change in
    select * from public.exam_proctor_changes
    where exam_id = p_exam_id and id = any(p_change_ids)
    order by version for update
  loop
    if p_action = 'archive' and v_change.archived_at is null then
      update public.exam_proctor_changes set archived_at = clock_timestamp(), archived_by = p_actor_id
      where id = v_change.id;
      insert into public.exam_proctor_change_actions(exam_id,change_id,action,actor_id,reason)
      values(p_exam_id,v_change.id,'archived',p_actor_id,nullif(btrim(coalesce(p_reason,'')), ''));
      v_count := v_count + 1;
    elsif p_action = 'restore' and v_change.archived_at is not null then
      update public.exam_proctor_changes set archived_at = null, archived_by = null where id = v_change.id;
      insert into public.exam_proctor_change_actions(exam_id,change_id,action,actor_id,reason)
      values(p_exam_id,v_change.id,'restored',p_actor_id,nullif(btrim(coalesce(p_reason,'')), ''));
      v_count := v_count + 1;
    end if;
  end loop;
  return jsonb_build_object('success',true,'action',p_action,'affected',v_count);
end;
$function$;

revoke all on function private.manage_exam_proctor_changes(uuid,uuid,text,uuid[],text)
  from public, anon, authenticated, service_role;
grant execute on function private.manage_exam_proctor_changes(uuid,uuid,text,uuid[],text) to service_role;

create or replace function public.manage_exam_proctor_changes(
  p_exam_id uuid, p_actor_id uuid, p_action text, p_change_ids uuid[], p_reason text default null
) returns jsonb
language sql security definer
set search_path = pg_catalog, public, private
as $function$
  select private.manage_exam_proctor_changes(p_exam_id,p_actor_id,p_action,p_change_ids,p_reason);
$function$;
revoke all on function public.manage_exam_proctor_changes(uuid,uuid,text,uuid[],text)
  from public, anon, authenticated, service_role;
grant execute on function public.manage_exam_proctor_changes(uuid,uuid,text,uuid[],text) to service_role;
