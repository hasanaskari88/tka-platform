create table if not exists public.student_publications (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  type text not null check (type in ('report', 'certificate', 'award', 'announcement')),
  title text not null,
  document_data jsonb not null,
  published_by uuid references public.profiles(id) on delete set null,
  published_at timestamptz not null default now(),
  read_at timestamptz,
  updated_at timestamptz not null default now(),
  withdrawn_at timestamptz
);

create index if not exists student_publications_student_published_idx
  on public.student_publications (student_id, published_at desc);
create index if not exists student_publications_published_idx
  on public.student_publications (published_at desc);

alter table public.student_publications enable row level security;

drop policy if exists "Teachers manage all student publications" on public.student_publications;
create policy "Teachers manage all student publications"
  on public.student_publications for all to authenticated
  using (public.is_teacher_or_admin())
  with check (public.is_teacher_or_admin());

drop policy if exists "Students read own active publications" on public.student_publications;
create policy "Students read own active publications"
  on public.student_publications for select to authenticated
  using (student_id = (select auth.uid()) and withdrawn_at is null);

revoke all on public.student_publications from anon, authenticated;
grant select, insert, update, delete on public.student_publications to authenticated;

create or replace function public.mark_student_publication_read(p_publication_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Sesi pengguna tidak valid.';
  end if;

  update public.student_publications
     set read_at = coalesce(read_at, now())
   where id = p_publication_id
     and student_id = auth.uid()
     and withdrawn_at is null;

  if not found then
    raise exception 'Dokumen tidak ditemukan atau tidak dapat diakses.';
  end if;
end;
$$;

revoke all on function public.mark_student_publication_read(uuid) from public, anon;
grant execute on function public.mark_student_publication_read(uuid) to authenticated;
