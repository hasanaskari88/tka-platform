do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'exam_sessions'
  ) then
    alter publication supabase_realtime add table public.exam_sessions;
  end if;
end
$$;
