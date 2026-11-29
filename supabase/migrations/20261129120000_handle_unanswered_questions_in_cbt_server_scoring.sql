-- Clear scalar targets make unanswered questions safe (SELECT INTO sets them to NULL).
create or replace function public.complete_exam_session_server(p_session_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $function$
declare
  v_session public.exam_sessions%rowtype;
  question_row record;
  v_selected_option text;
  v_answer_text text;
  v_selected_answers jsonb;
  v_user jsonb;
  v_correct jsonb;
  v_correct_key text;
  v_max numeric;
  v_points numeric;
  v_auto_max numeric := 0;
  v_total numeric := 0;
  v_correct_count integer := 0;
  v_correct_len integer;
  v_right integer;
  v_wrong integer;
  v_matrix_count integer;
  v_score numeric;
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'not_authorized' using errcode = '42501'; end if;
  select * into v_session from public.exam_sessions where id = p_session_id for update;
  if not found then raise exception 'session_not_found' using errcode = 'P0002'; end if;
  if v_session.status = 'completed' then
    return jsonb_build_object('completed', true, 'already_completed', true, 'score', coalesce(v_session.score, 0), 'total_correct', coalesce(v_session.total_correct, 0));
  end if;
  if v_session.status not in ('ongoing', 'paused') or (v_session.status = 'paused' and coalesce(v_session.force_submit_state, '') <> 'requested') then
    raise exception 'session_not_active' using errcode = '55000';
  end if;
  select count(*) into v_correct_len from public.questions q where q.exam_id = v_session.exam_id and coalesce(q.question_type, 'multiple_choice') not in ('essay', 'uraian');
  select count(*) into v_right from public.questions q join private.question_answer_keys k on k.question_id = q.id where q.exam_id = v_session.exam_id and coalesce(q.question_type, 'multiple_choice') not in ('essay', 'uraian');
  if v_right <> v_correct_len then raise exception 'private_answer_keys_incomplete' using errcode = '55000'; end if;

  for question_row in
    select q.id, q.question_type, q.max_score, k.correct_option, k.correct_answer, k.correct_answers
    from public.questions q join private.question_answer_keys k on k.question_id = q.id
    where q.exam_id = v_session.exam_id and coalesce(q.question_type, 'multiple_choice') not in ('essay', 'uraian')
  loop
    v_max := coalesce(nullif(question_row.max_score, 0), 1);
    v_auto_max := v_auto_max + v_max;
    v_points := 0; v_user := null; v_correct := question_row.correct_answers;
    v_selected_option := null; v_answer_text := null; v_selected_answers := null;
    select selected_option, user_answer, selected_answers into v_selected_option, v_answer_text, v_selected_answers
    from public.answers where session_id = v_session.id and question_id = question_row.id limit 1;
    v_user := v_selected_answers;
    if v_user is null and v_answer_text is not null then
      begin v_user := v_answer_text::jsonb;
      exception when others then v_user := null;
      end;
    end if;

    if coalesce(question_row.question_type, 'multiple_choice') = 'multiple_choice' then
      if upper(trim(coalesce(v_selected_option, v_answer_text, ''))) = upper(trim(coalesce(question_row.correct_option, question_row.correct_answer, '')))
         and trim(coalesce(question_row.correct_option, question_row.correct_answer, '')) <> '' then v_points := v_max; end if;
    elsif question_row.question_type = 'complex_multiple_choice' then
      if v_correct is null or jsonb_typeof(v_correct) <> 'array' then
        if trim(coalesce(question_row.correct_option, question_row.correct_answer, '')) <> '' then v_correct := jsonb_build_array(coalesce(question_row.correct_option, question_row.correct_answer)); end if;
      end if;
      v_correct_len := 0; v_right := 0; v_wrong := 0;
      if jsonb_typeof(v_correct) = 'array' then
        select count(*) into v_correct_len from jsonb_array_elements(v_correct);
        if jsonb_typeof(v_user) = 'array' then
          select count(*) into v_right from jsonb_array_elements_text(v_user) chosen(value)
          where exists (select 1 from jsonb_array_elements_text(v_correct) expected(value) where upper(trim(expected.value)) = upper(trim(chosen.value)));
          select count(*) into v_wrong from jsonb_array_elements_text(v_user) chosen(value)
          where not exists (select 1 from jsonb_array_elements_text(v_correct) expected(value) where upper(trim(expected.value)) = upper(trim(chosen.value)));
        end if;
      end if;
      if v_correct_len > 0 then v_points := v_max * greatest(0, v_right - v_wrong)::numeric / v_correct_len; end if;
    elsif question_row.question_type = 'true_false_matrix' then
      v_matrix_count := 0; v_right := 0;
      if jsonb_typeof(v_correct) = 'object' then
        for v_correct_key in select jsonb_object_keys(v_correct) loop
          v_matrix_count := v_matrix_count + 1;
          if lower(trim(coalesce(v_user ->> v_correct_key, ''))) = lower(trim(coalesce(v_correct ->> v_correct_key, ''))) then v_right := v_right + 1; end if;
        end loop;
      end if;
      if v_matrix_count > 0 then v_points := v_max * v_right::numeric / v_matrix_count; end if;
    end if;
    v_total := v_total + v_points;
    if v_points >= v_max - 0.000001 then v_correct_count := v_correct_count + 1; end if;
    update public.answers set points_earned = v_points where session_id = v_session.id and question_id = question_row.id;
  end loop;

  v_score := case when v_auto_max > 0 then round((v_total / v_auto_max) * 100, 2) else 0 end;
  update public.exam_sessions set status = 'completed', score = v_score, total_correct = v_correct_count,
    completed_at = now(), submitted_at = now(), end_time = now(),
    force_submit_state = case when force_submit_state = 'requested' then 'responded' else 'completed' end
  where id = v_session.id and status in ('ongoing', 'paused');
  return jsonb_build_object('completed', true, 'already_completed', false, 'score', v_score, 'total_correct', v_correct_count);
end;
$function$;
