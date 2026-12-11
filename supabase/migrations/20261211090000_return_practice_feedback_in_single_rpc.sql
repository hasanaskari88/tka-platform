CREATE OR REPLACE FUNCTION public.check_practice_answer_server(
  p_attempt_id uuid,
  p_question_id uuid,
  p_user_id uuid,
  p_user_answer jsonb,
  p_action text DEFAULT 'answer'::text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
DECLARE
  v_result jsonb;
  v_key private.question_answer_keys%rowtype;
BEGIN
  v_result := private.check_practice_answer_server(
    p_attempt_id, p_question_id, p_user_id, p_user_answer, p_action
  );

  IF p_action = 'answer'
     AND v_result IS NOT NULL
     AND (v_result ? 'is_correct' OR v_result ? 'already_answered') THEN
    SELECT * INTO v_key
    FROM private.question_answer_keys
    WHERE question_id = p_question_id;

    IF FOUND THEN
      v_result := v_result || jsonb_build_object(
        'correct_option', v_key.correct_option,
        'correct_answer', v_key.correct_answer,
        'correct_answers', v_key.correct_answers,
        'explanation', v_key.explanation
      );
    END IF;
  END IF;

  RETURN v_result;
END;
$function$;

REVOKE ALL ON FUNCTION public.check_practice_answer_server(uuid, uuid, uuid, jsonb, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_practice_answer_server(uuid, uuid, uuid, jsonb, text) TO service_role;
