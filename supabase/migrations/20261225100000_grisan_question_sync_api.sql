-- Read-only snapshot contract for the Grisan Universe partner.
-- The answer-key mirror stays private; only this bounded service-role RPC can return it.
create or replace function public.get_grisan_question_snapshot()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
declare
  v_package_count integer;
  v_question_count bigint;
  v_missing_keys bigint;
  v_empty_packages bigint;
  v_packages jsonb;
begin
  select count(*) into v_package_count
  from public.exams e
  where e.is_published is true;

  if v_package_count > 100 then
    raise exception 'Jumlah paket terbit melebihi batas integrasi Grisan (100)';
  end if;

  select count(*) into v_question_count
  from public.questions q
  join public.exams e on e.id = q.exam_id
  where e.is_published is true;

  if v_question_count > 5000 then
    raise exception 'Jumlah soal terbit melebihi batas integrasi Grisan (5000)';
  end if;

  select count(*) into v_empty_packages
  from public.exams e
  where e.is_published is true
    and not exists (select 1 from public.questions q where q.exam_id = e.id);

  if v_empty_packages > 0 then
    raise exception 'Ada paket terbit tanpa soal; snapshot tidak boleh parsial';
  end if;

  select count(*) into v_missing_keys
  from public.questions q
  join public.exams e on e.id = q.exam_id
  left join private.question_answer_keys k on k.question_id = q.id
  where e.is_published is true
    and k.question_id is null;

  if v_missing_keys > 0 then
    raise exception 'Kunci privat belum lengkap; snapshot tidak boleh parsial';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', e.id::text,
        'title', e.title,
        'subtest', e.subtest,
        'description', e.description,
        'activity_type', e.activity_type,
        'target_mode', e.target_mode,
        'show_results', e.show_results,
        'published_at', e.created_at,
        'questions', coalesce(qs.questions, '[]'::jsonb)
      )
      order by e.created_at desc, e.id
    ),
    '[]'::jsonb
  )
  into v_packages
  from public.exams e
  cross join lateral (
    select jsonb_agg(
      (to_jsonb(q) - 'correct_option' - 'correct_answer' - 'correct_answers' - 'explanation')
      || jsonb_build_object(
        'question_type', coalesce(q.question_type, 'multiple_choice'),
        'correct_option', k.correct_option,
        'correct_answer', k.correct_answer,
        'correct_answers', k.correct_answers,
        'explanation', k.explanation
      )
      order by q.sort_order nulls last, q.created_at, q.id
    ) as questions
    from public.questions q
    join private.question_answer_keys k on k.question_id = q.id
    where q.exam_id = e.id
  ) qs
  where e.is_published is true
    and jsonb_array_length(coalesce(qs.questions, '[]'::jsonb)) > 0;

  return jsonb_build_object('version', 1, 'packages', v_packages);
end;
$$;

revoke all on function public.get_grisan_question_snapshot() from public, anon, authenticated;
grant execute on function public.get_grisan_question_snapshot() to service_role;

comment on function public.get_grisan_question_snapshot() is
  'Bounded read-only question snapshot for Grisan. Returns published packages and private answer keys to service_role only.';
