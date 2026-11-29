CREATE OR REPLACE FUNCTION public.get_practice_answer_feedback(p_attempt_id uuid, p_question_id uuid, p_user_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
  select private.get_practice_answer_feedback(p_attempt_id, p_question_id, p_user_id);
$function$


CREATE OR REPLACE FUNCTION private.get_practice_answer_feedback(p_attempt_id uuid, p_question_id uuid, p_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare
  v_key private.question_answer_keys%rowtype;
  v_answer public.practice_attempt_answers%rowtype;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Forbidden';
  end if;

  if not exists (
    select 1 from public.practice_attempts
    where id = p_attempt_id and user_id = p_user_id
  ) then
    raise exception 'Attempt tidak ditemukan.';
  end if;

  select * into v_answer
  from public.practice_attempt_answers
  where attempt_id = p_attempt_id
    and question_id = p_question_id
    and is_correct is not null;

  if not found then
    return '{}'::jsonb;
  end if;

  select * into v_key
  from private.question_answer_keys
  where question_id = p_question_id;

  if not found then
    return '{}'::jsonb;
  end if;

  return jsonb_build_object(
    'correct_option', v_key.correct_option,
    'correct_answer', v_key.correct_answer,
    'correct_answers', v_key.correct_answers,
    'explanation', v_key.explanation
  );
end;
$function$



revoke all on function private.get_practice_answer_feedback(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function private.get_practice_answer_feedback(uuid, uuid, uuid) to service_role;
revoke all on function public.get_practice_answer_feedback(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.get_practice_answer_feedback(uuid, uuid, uuid) to service_role;
