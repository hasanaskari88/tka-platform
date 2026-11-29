-- Keep automatic timeout / proctor force-submit scoring on the private answer-key mirror.
-- The function is called by the existing scheduled job; no browser CBT flow is changed.
-- Fail closed if any non-essay question is missing its private key.

create or replace function private.finalize_timed_out_force_submissions()
returns integer
language plpgsql
set search_path to 'pg_catalog', 'public', 'private'
as $function$
declare
  session_row record;
  question_row record;
  answer_row record;
  user_json jsonb;
  correct_json jsonb;
  correct_key text;
  correct_len integer;
  correct_count integer;
  wrong_count integer;
  matrix_count integer;
  question_points numeric;
  question_max numeric;
  auto_max numeric;
  total_earned numeric;
  v_total_correct integer;
  finalized integer := 0;
  expected_question_count integer;
  keyed_question_count integer;
begin
  for session_row in
    select s.id, s.exam_id
    from public.exam_sessions s
    where s.status in ('ongoing', 'paused')
      and (
        (s.force_submit_state = 'requested' and s.force_submit_deadline_at <= now())
        or (
          s.status = 'ongoing'
          and exists (
            select 1 from public.exams e
            where e.id = s.exam_id
              and s.start_time + ((
                coalesce(nullif(e.duration_minutes, 0), 15) * 60
                + coalesce(s.paused_duration_seconds, 0)
                + coalesce(s.extra_time_seconds, 0)
              ) * interval '1 second') <= now()
          )
        )
        or (
          s.status = 'paused'
          and s.paused_at is not null
          and exists (
            select 1 from public.exams e
            where e.id = s.exam_id
              and s.start_time + ((
                coalesce(nullif(e.duration_minutes, 0), 15) * 60
                + coalesce(s.paused_duration_seconds, 0)
                + coalesce(s.extra_time_seconds, 0)
              ) * interval '1 second') <= s.paused_at
          )
        )
      )
    order by coalesce(s.force_submit_deadline_at, s.start_time)
    for update of s skip locked
  loop
    select count(*) into expected_question_count
    from public.questions q
    where q.exam_id = session_row.exam_id
      and coalesce(q.question_type, 'multiple_choice') not in ('essay', 'uraian');

    select count(*) into keyed_question_count
    from public.questions q
    join private.question_answer_keys k on k.question_id = q.id
    where q.exam_id = session_row.exam_id
      and coalesce(q.question_type, 'multiple_choice') not in ('essay', 'uraian');

    if keyed_question_count <> expected_question_count then
      raise exception
        'Force submit dibatalkan: kunci privat tidak lengkap untuk exam % (soal %, kunci %)',
        session_row.exam_id, expected_question_count, keyed_question_count;
    end if;

    auto_max := 0;
    total_earned := 0;
    v_total_correct := 0;

    for question_row in
      select
        q.id,
        q.question_type,
        q.max_score,
        k.correct_option,
        k.correct_answer,
        k.correct_answers
      from public.questions q
      join private.question_answer_keys k on k.question_id = q.id
      where q.exam_id = session_row.exam_id
        and coalesce(q.question_type, 'multiple_choice') not in ('essay', 'uraian')
    loop
      question_max := coalesce(nullif(question_row.max_score, 0), 1);
      auto_max := auto_max + question_max;
      question_points := 0;
      correct_json := question_row.correct_answers;
      user_json := null;
      correct_count := 0;
      wrong_count := 0;
      correct_len := 0;
      matrix_count := 0;

      select * into answer_row
      from public.answers
      where session_id = session_row.id
        and question_id = question_row.id
      limit 1;

      if answer_row.id is not null then
        begin
          user_json := answer_row.selected_answers;
          if user_json is null and answer_row.user_answer is not null then
            user_json := answer_row.user_answer::jsonb;
          end if;
        exception when others then
          user_json := null;
        end;
      end if;

      if coalesce(question_row.question_type, 'multiple_choice') = 'multiple_choice' then
        if upper(trim(coalesce(answer_row.selected_option, answer_row.user_answer, ''))) =
           upper(trim(coalesce(question_row.correct_option, question_row.correct_answer, '')))
           and trim(coalesce(question_row.correct_option, question_row.correct_answer, '')) <> '' then
          question_points := question_max;
        end if;
      elsif question_row.question_type = 'complex_multiple_choice' then
        if jsonb_typeof(correct_json) = 'array' then
          select count(*) into correct_len
          from jsonb_array_elements(correct_json);

          if jsonb_typeof(user_json) = 'array' then
            select count(*) into correct_count
            from jsonb_array_elements_text(user_json) chosen(value)
            where exists (
              select 1
              from jsonb_array_elements_text(correct_json) expected(value)
              where upper(trim(expected.value)) = upper(trim(chosen.value))
            );

            select count(*) into wrong_count
            from jsonb_array_elements_text(user_json) chosen(value)
            where not exists (
              select 1
              from jsonb_array_elements_text(correct_json) expected(value)
              where upper(trim(expected.value)) = upper(trim(chosen.value))
            );
          end if;
        end if;

        if correct_len > 0 then
          question_points :=
            question_max * greatest(0, correct_count - wrong_count)::numeric / correct_len;
        end if;
      elsif question_row.question_type = 'true_false_matrix' then
        if jsonb_typeof(correct_json) = 'object' then
          for correct_key in select jsonb_object_keys(correct_json) loop
            matrix_count := matrix_count + 1;
            if lower(trim(coalesce(user_json ->> correct_key, ''))) =
               lower(trim(coalesce(correct_json ->> correct_key, ''))) then
              correct_count := correct_count + 1;
            end if;
          end loop;
        end if;

        if matrix_count > 0 then
          question_points := question_max * correct_count::numeric / matrix_count;
        end if;
      end if;

      total_earned := total_earned + question_points;

      if question_points >= question_max - 0.000001 then
        v_total_correct := v_total_correct + 1;
      end if;

      update public.answers
      set points_earned = question_points
      where session_id = session_row.id
        and question_id = question_row.id;
    end loop;

    update public.exam_sessions
    set status = 'completed',
        score = case
          when auto_max > 0 then round((total_earned / auto_max) * 100, 2)
          else 0
        end,
        total_correct = v_total_correct,
        completed_at = now(),
        submitted_at = now(),
        end_time = now(),
        force_submit_state = case
          when force_submit_state = 'requested' then 'timed_out'
          else 'completed'
        end
    where id = session_row.id
      and status in ('ongoing', 'paused');

    if found then
      finalized := finalized + 1;
    end if;
  end loop;

  return finalized;
end;
$function$;
