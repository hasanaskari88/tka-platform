create or replace function public.get_admin_exam_questions(p_exam_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
declare
  v_questions jsonb;
  v_question_count bigint;
  v_key_count bigint;
begin
  if p_exam_id is null then
    raise exception 'ID ujian wajib diisi';
  end if;

  select count(*) into v_question_count
  from public.questions q
  where q.exam_id = p_exam_id;

  select count(*) into v_key_count
  from public.questions q
  join private.question_answer_keys k on k.question_id = q.id
  where q.exam_id = p_exam_id;

  if v_question_count <> v_key_count then
    raise exception 'Kunci privat belum lengkap untuk seluruh soal ujian';
  end if;

  select coalesce(
    jsonb_agg(
      to_jsonb(q) || jsonb_build_object(
        'correct_option', k.correct_option,
        'correct_answer', k.correct_answer,
        'correct_answers', k.correct_answers,
        'explanation', k.explanation
      )
      order by q.created_at asc
    ),
    '[]'::jsonb
  )
  into v_questions
  from public.questions q
  join private.question_answer_keys k on k.question_id = q.id
  where q.exam_id = p_exam_id;

  return v_questions;
end;
$$;

revoke all on function public.get_admin_exam_questions(uuid) from public, anon, authenticated;
grant execute on function public.get_admin_exam_questions(uuid) to service_role;

comment on function public.get_admin_exam_questions(uuid) is
  'Returns exam question content with private answer keys for authenticated admin server routes only. Never grant execution to browser roles.';