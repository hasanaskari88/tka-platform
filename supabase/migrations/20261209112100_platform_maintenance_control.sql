begin;

create table if not exists public.platform_maintenance_settings (
  id text primary key default 'singleton' check (id = 'singleton'),
  enabled boolean not null default false,
  message text not null default 'Website sedang dalam pemeliharaan. Silakan kembali beberapa saat lagi.',
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into public.platform_maintenance_settings (id, enabled)
values ('singleton', false)
on conflict (id) do nothing;
alter table public.platform_maintenance_settings enable row level security;
revoke all on table public.platform_maintenance_settings from public, anon, authenticated;
grant all on table public.platform_maintenance_settings to service_role;

create table if not exists public.platform_control_events (
  id uuid primary key default gen_random_uuid(),
  event_type text not null check (event_type in (
    'maintenance_enabled','maintenance_disabled','inspection_completed',
    'sync_plan_created','environment_switch','sync_executed'
  )),
  actor_id uuid references public.profiles(id) on delete set null,
  source_environment text check (source_environment in ('production','test')),
  target_environment text check (target_environment in ('production','test')),
  result text not null default 'success' check (result in ('success','blocked','failed')),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists platform_control_events_created_at_idx
  on public.platform_control_events (created_at desc);
alter table public.platform_control_events enable row level security;
revoke all on table public.platform_control_events from public, anon, authenticated;
grant all on table public.platform_control_events to service_role;

create or replace function public.set_platform_maintenance(
  p_enabled boolean, p_actor_id uuid, p_message text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_current public.platform_maintenance_settings%rowtype;
  v_active_sessions integer;
  v_message text;
begin
  if p_actor_id is null or not exists (
    select 1 from public.profiles p
    where p.id = p_actor_id and p.role::text in ('admin','teacher')
  ) then
    raise exception 'not_authorized' using errcode = '42501';
  end if;

  select * into v_current
  from public.platform_maintenance_settings
  where id = 'singleton'
  for update;

  if not found then
    raise exception 'maintenance_settings_missing' using errcode = 'P0002';
  end if;

  if p_enabled and not v_current.enabled then
    select count(*) into v_active_sessions
    from public.exam_sessions
    where status::text in ('ongoing','paused');
    if v_active_sessions > 0 then
      raise exception 'active_exam_sessions:%', v_active_sessions using errcode = '55000';
    end if;
  end if;

  v_message := left(coalesce(
    nullif(trim(p_message), ''),
    'Website sedang dalam pemeliharaan. Silakan kembali beberapa saat lagi.'
  ), 300);

  if v_current.enabled is distinct from p_enabled then
    update public.platform_maintenance_settings
    set enabled = p_enabled, message = v_message,
        updated_by = p_actor_id, updated_at = now()
    where id = 'singleton' returning * into v_current;

    insert into public.platform_control_events (event_type, actor_id, result, details)
    values (
      case when p_enabled then 'maintenance_enabled' else 'maintenance_disabled' end,
      p_actor_id, 'success', jsonb_build_object('message', v_current.message)
    );
  elsif p_message is not null and v_current.message is distinct from v_message then
    update public.platform_maintenance_settings
    set message = v_message, updated_by = p_actor_id, updated_at = now()
    where id = 'singleton' returning * into v_current;
  end if;

  return jsonb_build_object(
    'enabled', v_current.enabled,
    'message', v_current.message,
    'updated_at', v_current.updated_at
  );
end;
$$;
revoke all on function public.set_platform_maintenance(boolean,uuid,text) from public, anon, authenticated;
grant execute on function public.set_platform_maintenance(boolean,uuid,text) to service_role;
commit;
