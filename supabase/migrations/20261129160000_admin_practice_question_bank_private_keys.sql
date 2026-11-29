create or replace function public.get_admin_practice_question_bank(
  p_exclude_exam_id uuid,
  p_limit integer default 150
)
returns jsonb
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_result jsonb;
  v_missing integer;
begin
  if p_limit is null or p_limit < 1 or p_limit > 500 then
    raise exception 'Invalid question bank limit';
  end if;

  select count(*)
    into v_missing
  from (
    select q.id
    from public.questions q
    where q.exam_id <> p_exclude_exam_id
    order by q.created_at desc nulls last, q.id
    limit p_limit
  ) selected
  left join private.question_answer_keys k on k.question_id = selected.id
  where k.question_id is null;

  if v_missing > 0 then
    raise exception 'Private answer key mirror is incomplete for admin question bank';
  end if;

  select coalesce(
    jsonb_agg(
      (to_jsonb(q) - 'correct_option' - 'correct_answer' - 'correct_answers' - 'explanation')
      || jsonb_build_object(
        'correct_option', k.correct_option,
        'correct_answer', k.correct_answer,
        'correct_answers', k.correct_answers,
        'explanation', k.explanation,
        'exams', jsonb_build_object('subtest', e.subtest, 'title', e.title)
      )
      order by q.created_at desc nulls last, q.id
    ),
    '[]'::jsonb
  )
  into v_result
  from (
    select q1.id
    from public.questions q1
    where q1.exam_id <> p_exclude_exam_id
    order by q1.created_at desc nulls last, q1.id
    limit p_limit
  ) selected
  join public.questions q on q.id = selected.id
  join public.exams e on e.id = q.exam_id
  join private.question_answer_keys k on k.question_id = q.id;

  return v_result;
end;
$$;

revoke all on function public.get_admin_practice_question_bank(uuid, integer) from public;
revoke all on function public.get_admin_practice_question_bank(uuid, integer) from anon;
revoke all on function public.get_admin_practice_question_bank(uuid, integer) from authenticated;
grant execute on function public.get_admin_practice_question_bank(uuid, integer) to service_role;