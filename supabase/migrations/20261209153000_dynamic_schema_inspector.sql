-- Read-only schema inventory for the dynamic Production/Test inspector.
-- The function returns database metadata only; it never reads application row contents.
create or replace function public.platform_schema_snapshot()
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog
as $function$
  select jsonb_build_object(
    'generated_at', now(),
    'tables', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.schema_name, x.table_name)
      from (
        select
          n.nspname as schema_name,
          c.relname as table_name,
          c.relrowsecurity as rls_enabled,
          c.relforcerowsecurity as rls_forced,
          coalesce((
            select jsonb_agg(jsonb_build_object(
              'name', col.column_name,
              'ordinal', col.ordinal_position,
              'data_type', col.data_type,
              'udt_name', col.udt_name,
              'nullable', col.is_nullable,
              'default', col.column_default
            ) order by col.ordinal_position)
            from information_schema.columns col
            where col.table_schema = n.nspname
              and col.table_name = c.relname
          ), '[]'::jsonb) as columns,
          coalesce((
            select jsonb_agg(jsonb_build_object(
              'name', con.conname,
              'type', con.contype,
              'definition', pg_get_constraintdef(con.oid, true)
            ) order by con.conname)
            from pg_constraint con
            where con.conrelid = c.oid
          ), '[]'::jsonb) as constraints
        from pg_class c
        join pg_namespace n on n.oid = c.relnamespace
        where c.relkind = 'r'
          and n.nspname in ('public', 'private')
      ) x
    ), '[]'::jsonb),
    'indexes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'schema_name', schemaname,
        'table_name', tablename,
        'index_name', indexname,
        'definition', indexdef
      ) order by schemaname, tablename, indexname)
      from pg_indexes
      where schemaname in ('public', 'private')
    ), '[]'::jsonb),
    'functions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'schema_name', n.nspname,
        'name', p.proname,
        'arguments', pg_get_function_identity_arguments(p.oid),
        'definition', pg_get_functiondef(p.oid),
        'security_definer', p.prosecdef,
        'configuration', coalesce(p.proconfig, array[]::text[])
      ) order by n.nspname, p.proname, pg_get_function_identity_arguments(p.oid))
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      where n.nspname in ('public', 'private')
        and p.prokind in ('f', 'p')
    ), '[]'::jsonb),
    'triggers', coalesce((
      select jsonb_agg(jsonb_build_object(
        'schema_name', n.nspname,
        'table_name', c.relname,
        'name', t.tgname,
        'definition', pg_get_triggerdef(t.oid, true)
      ) order by n.nspname, c.relname, t.tgname)
      from pg_trigger t
      join pg_class c on c.oid = t.tgrelid
      join pg_namespace n on n.oid = c.relnamespace
      where not t.tgisinternal
        and n.nspname in ('public', 'private')
    ), '[]'::jsonb),
    'policies', coalesce((
      select jsonb_agg(jsonb_build_object(
        'schema_name', schemaname,
        'table_name', tablename,
        'name', policyname,
        'command', cmd,
        'roles', roles,
        'using', qual,
        'check', with_check
      ) order by schemaname, tablename, policyname)
      from pg_policies
      where schemaname in ('public', 'private')
    ), '[]'::jsonb),
    'privileges', coalesce((
      select jsonb_agg(jsonb_build_object(
        'schema_name', n.nspname,
        'table_name', c.relname,
        'role_name', r.rolname,
        'select', has_table_privilege(r.oid, c.oid, 'SELECT'),
        'insert', has_table_privilege(r.oid, c.oid, 'INSERT'),
        'update', has_table_privilege(r.oid, c.oid, 'UPDATE'),
        'delete', has_table_privilege(r.oid, c.oid, 'DELETE'),
        'truncate', has_table_privilege(r.oid, c.oid, 'TRUNCATE'),
        'references', has_table_privilege(r.oid, c.oid, 'REFERENCES'),
        'trigger', has_table_privilege(r.oid, c.oid, 'TRIGGER')
      ) order by n.nspname, c.relname, r.rolname)
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      cross join pg_roles r
      where c.relkind = 'r'
        and n.nspname in ('public', 'private')
        and r.rolname in ('anon', 'authenticated', 'service_role')
    ), '[]'::jsonb),
    'enums', coalesce((
      select jsonb_agg(jsonb_build_object(
        'schema_name', n.nspname,
        'name', typ.typname,
        'labels', typ.enum_labels
      ) order by n.nspname, typ.typname)
      from (
        select t.oid, t.typnamespace, t.typname,
          array_agg(e.enumlabel order by e.enumsortorder) as enum_labels
        from pg_type t
        join pg_enum e on e.enumtypid = t.oid
        group by t.oid, t.typnamespace, t.typname
      ) typ
      join pg_namespace n on n.oid = typ.typnamespace
      where n.nspname in ('public', 'private')
    ), '[]'::jsonb)
  );
$function$;

revoke all on function public.platform_schema_snapshot() from public, anon, authenticated;
grant execute on function public.platform_schema_snapshot() to service_role;
