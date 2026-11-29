CREATE OR REPLACE FUNCTION public.finish_practice_quiz_attempt(p_attempt_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_user_id uuid := auth.uid();
  v_role text;
  v_attempt public.practice_attempts%rowtype;
  v_answered integer;
  v_correct integer;
  v_score numeric;
  v_best_score numeric;
  v_answer_xp integer;
  v_streak_xp integer;
  v_improvement integer;
  v_total_xp integer;
  v_new_xp integer;
  v_new_level integer;
begin
  if v_user_id is null then
    raise exception 'Anda harus login.';
  end if;

  select role::text into v_role
  from public.profiles
  where id = v_user_id;

  if v_role is distinct from 'student' and v_role is distinct from 'admin' then
    raise exception 'Hanya siswa dan admin yang dapat menyelesaikan latihan.';
  end if;

  select * into v_attempt
  from public.practice_attempts
  where id = p_attempt_id and user_id = v_user_id
  for update;

  if not found then
    raise exception 'Attempt tidak ditemukan.';
  end if;

  if v_attempt.status = 'completed' then
    return jsonb_build_object(
      'already_completed', true,
      'score', v_attempt.score,
      'total_xp', v_attempt.total_xp
    );
  end if;

  if v_attempt.status <> 'in_progress' then
    raise exception 'Attempt ini tidak sedang berlangsung.';
  end if;

  select
    count(*) filter (where is_correct is not null)::integer,
    count(*) filter (where is_correct is true)::integer,
    coalesce(sum(greatest(xp_earned - streak_xp, 0)), 0)::integer,
    coalesce(sum(streak_xp), 0)::integer
  into v_answered, v_correct, v_answer_xp, v_streak_xp
  from public.practice_attempt_answers
  where attempt_id = p_attempt_id;

  if v_answered > v_attempt.total_questions then
    raise exception 'Data jawaban latihan tidak valid.';
  end if;

  v_score := case
    when v_attempt.total_questions > 0
    then round(100.0 * v_correct / v_attempt.total_questions, 2)
    else 0
  end;

  select max(score) into v_best_score
  from public.practice_attempts
  where user_id = v_user_id
    and exam_id = v_attempt.exam_id
    and status = 'completed';

  v_improvement := case
    when v_best_score is not null and v_score > v_best_score
    then floor((v_score - v_best_score) / 10)::integer * 5
    else 0
  end;

  v_total_xp := v_answer_xp + v_streak_xp + v_improvement;

  update public.practice_attempts
  set status = 'completed',
      answered_count = v_answered,
      correct_count = v_correct,
      wrong_count = v_answered - v_correct,
      score = v_score,
      answer_xp = v_answer_xp,
      streak_xp = v_streak_xp,
      improvement_xp = v_improvement,
      total_xp = v_total_xp,
      completed_at = now()
  where id = p_attempt_id;

  update public.profiles
  set xp = coalesce(xp, 0) + v_total_xp,
      level = public.calculate_level_from_xp((coalesce(xp, 0) + v_total_xp)::bigint)
  where id = v_user_id
  returning xp, level into v_new_xp, v_new_level;

  return jsonb_build_object(
    'already_completed', false,
    'score', v_score,
    'answered_count', v_answered,
    'correct_count', v_correct,
    'answer_xp', v_answer_xp,
    'streak_xp', v_streak_xp,
    'improvement_xp', v_improvement,
    'total_xp', v_total_xp,
    'xp', v_new_xp,
    'level', v_new_level
  );
end;
$function$


CREATE OR REPLACE FUNCTION public.check_practice_answer_server(p_attempt_id uuid, p_question_id uuid, p_user_id uuid, p_user_answer jsonb, p_action text DEFAULT 'answer'::text)
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
  select private.check_practice_answer_server(
    p_attempt_id, p_question_id, p_user_id, p_user_answer, p_action
  );
$function$


CREATE OR REPLACE FUNCTION private.check_practice_answer_server(p_attempt_id uuid, p_question_id uuid, p_user_id uuid, p_user_answer jsonb, p_action text DEFAULT 'answer'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare
  v_attempt public.practice_attempts%rowtype;
  v_question public.questions%rowtype;
  v_existing public.practice_attempt_answers%rowtype;
  v_key private.question_answer_keys%rowtype;
  v_type text;
  v_correct_json jsonb;
  v_user_json jsonb;
  v_correct_values text[];
  v_user_values text[];
  v_key_name text;
  v_expected text;
  v_actual text;
  v_correct boolean := false;
  v_answer_xp integer := 0;
  v_streak_xp integer := 0;
  v_streak_count integer := 0;
  v_previous_streak integer := 0;
  v_previous_correct boolean := false;
  v_answered_count integer := 0;
  v_correct_count integer := 0;
  v_answer_xp_total integer := 0;
  v_streak_xp_total integer := 0;
  v_total_xp integer := 0;
  v_max_streak integer := 0;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Forbidden';
  end if;

  if p_action not in ('answer', 'skip') then
    raise exception 'Action latihan tidak valid.';
  end if;

  select * into v_attempt
  from public.practice_attempts
  where id = p_attempt_id
    and user_id = p_user_id
  for update;

  if not found or v_attempt.status <> 'in_progress' then
    raise exception 'Sesi latihan tidak ditemukan atau tidak aktif.';
  end if;

  select * into v_question
  from public.questions
  where id = p_question_id
    and exam_id = v_attempt.exam_id;

  if not found then
    raise exception 'Soal tidak termasuk dalam sesi latihan ini.';
  end if;

  v_type := coalesce(v_question.question_type, 'multiple_choice');

  select * into v_existing
  from public.practice_attempt_answers
  where attempt_id = p_attempt_id
    and question_id = p_question_id
  for update;

  if found and v_existing.is_correct is not null then
    select
      count(*) filter (where is_correct is not null)::integer,
      count(*) filter (where is_correct is true)::integer,
      coalesce(sum(greatest(xp_earned - streak_xp, 0)), 0)::integer,
      coalesce(sum(streak_xp), 0)::integer,
      coalesce(sum(xp_earned), 0)::integer,
      coalesce(max(streak_count), 0)::integer
    into v_answered_count, v_correct_count, v_answer_xp_total,
         v_streak_xp_total, v_total_xp, v_max_streak
    from public.practice_attempt_answers
    where attempt_id = p_attempt_id;

    return jsonb_build_object(
      'already_answered', true,
      'is_correct', v_existing.is_correct,
      'streak_count', v_existing.streak_count,
      'answer_xp', greatest(v_existing.xp_earned - v_existing.streak_xp, 0),
      'streak_xp', v_existing.streak_xp,
      'answered_count', v_answered_count,
      'correct_count', v_correct_count,
      'answer_xp_total', v_answer_xp_total,
      'streak_xp_total', v_streak_xp_total,
      'total_xp', v_total_xp,
      'max_streak', v_max_streak
    );
  end if;

  if p_action = 'skip' then
    insert into public.practice_attempt_answers (
      attempt_id, question_id, question_type, user_answer, correct_answer,
      is_correct, xp_earned, streak_count, streak_xp, answered_at
    ) values (
      p_attempt_id, p_question_id, v_type, null, null,
      null, 0, 0, 0, now()
    )
    on conflict (attempt_id, question_id) do update
      set question_type = excluded.question_type,
          user_answer = null,
          correct_answer = null,
          is_correct = null,
          xp_earned = 0,
          streak_count = 0,
          streak_xp = 0,
          answered_at = now();

    return jsonb_build_object('skipped', true, 'streak_count', 0);
  end if;

  select * into v_key
  from private.question_answer_keys
  where question_id = p_question_id;

  if not found then
    raise exception 'Kunci jawaban soal belum tersedia di penyimpanan privat.';
  end if;

  if v_type = 'multiple_choice' then
    if coalesce(v_key.correct_option, v_key.correct_answer, '') = '' then
      raise exception 'Kunci jawaban pilihan ganda belum diatur.';
    end if;
    v_correct := lower(trim(coalesce(p_user_answer #>> '{}', ''))) =
                 lower(trim(coalesce(v_key.correct_option, v_key.correct_answer, '')));

  elsif v_type = 'complex_multiple_choice' then
    v_correct_json := v_key.correct_answers;
    if v_correct_json is null then
      v_correct_json := to_jsonb(coalesce(v_key.correct_option, v_key.correct_answer));
    end if;
    if jsonb_typeof(v_correct_json) = 'string' then
      begin
        v_correct_json := (v_correct_json #>> '{}')::jsonb;
      exception when others then
        v_correct_json := jsonb_build_array(v_correct_json #>> '{}');
      end;
    end if;
    if jsonb_typeof(v_correct_json) <> 'array' then
      v_correct_json := jsonb_build_array(v_correct_json #>> '{}');
    end if;

    v_user_json := p_user_answer;
    if jsonb_typeof(v_user_json) = 'string' then
      begin
        v_user_json := (v_user_json #>> '{}')::jsonb;
      exception when others then
        v_user_json := jsonb_build_array(v_user_json #>> '{}');
      end;
    end if;
    if jsonb_typeof(v_user_json) <> 'array' then
      v_user_json := '[]'::jsonb;
    end if;

    select coalesce(array_agg(distinct upper(trim(value)) order by upper(trim(value))), '{}')
    into v_correct_values
    from jsonb_array_elements_text(v_correct_json) as values(value)
    where trim(value) <> '';

    select coalesce(array_agg(distinct upper(trim(value)) order by upper(trim(value))), '{}')
    into v_user_values
    from jsonb_array_elements_text(v_user_json) as values(value)
    where trim(value) <> '';

    if coalesce(array_length(v_correct_values, 1), 0) = 0 then
      raise exception 'Kunci PG kompleks belum valid.';
    end if;
    v_correct := v_correct_values = v_user_values;

  elsif v_type = 'true_false_matrix' then
    v_correct_json := v_key.correct_answers;
    v_user_json := p_user_answer;

    if v_correct_json is null or jsonb_typeof(v_correct_json) <> 'object' then
      raise exception 'Kunci matriks belum valid.';
    end if;
    if jsonb_typeof(v_user_json) = 'string' then
      begin
        v_user_json := (v_user_json #>> '{}')::jsonb;
      exception when others then
        v_user_json := '{}'::jsonb;
      end;
    end if;
    if v_user_json is null or jsonb_typeof(v_user_json) <> 'object' then
      v_user_json := '{}'::jsonb;
    end if;
    if jsonb_object_length(v_correct_json) = 0
       or jsonb_object_length(v_correct_json) <> coalesce(jsonb_array_length(v_question.options), 0) then
      raise exception 'Kunci matriks belum lengkap.';
    end if;

    v_correct := true;
    for v_key_name in select jsonb_object_keys(v_correct_json)
    loop
      v_expected := lower(trim(coalesce(v_correct_json ->> v_key_name, '')));
      v_actual := lower(trim(coalesce(v_user_json ->> v_key_name, '')));

      v_expected := case
        when v_expected in ('benar','true','1','b') then 'benar'
        when v_expected in ('salah','false','0','s') then 'salah'
        else v_expected
      end;
      v_actual := case
        when v_actual in ('benar','true','1','b') then 'benar'
        when v_actual in ('salah','false','0','s') then 'salah'
        else v_actual
      end;

      if v_actual = '' or v_actual <> v_expected then
        v_correct := false;
        exit;
      end if;
    end loop;
  else
    raise exception 'Jenis soal ini tidak didukung pada latihan otomatis.';
  end if;

  select coalesce(streak_count, 0), coalesce(is_correct, false)
  into v_previous_streak, v_previous_correct
  from public.practice_attempt_answers
  where attempt_id = p_attempt_id
    and question_id <> p_question_id
  order by answered_at desc
  limit 1;

  if v_correct then
    v_streak_count := case when v_previous_correct then v_previous_streak + 1 else 1 end;
    v_answer_xp := case when v_type = 'multiple_choice' then 10 else 15 end;
    v_streak_xp := case
      when v_streak_count >= 10 then 10
      when v_streak_count >= 6 then 8
      when v_streak_count >= 4 then 5
      when v_streak_count >= 2 then 2
      else 0
    end;
  else
    v_streak_count := 0;
  end if;

  insert into public.practice_attempt_answers (
    attempt_id, question_id, question_type, user_answer, correct_answer,
    is_correct, xp_earned, streak_count, streak_xp, answered_at
  ) values (
    p_attempt_id, p_question_id, v_type, p_user_answer, null,
    v_correct, v_answer_xp + v_streak_xp, v_streak_count, v_streak_xp, now()
  )
  on conflict (attempt_id, question_id) do update
    set question_type = excluded.question_type,
        user_answer = excluded.user_answer,
        correct_answer = null,
        is_correct = excluded.is_correct,
        xp_earned = excluded.xp_earned,
        streak_count = excluded.streak_count,
        streak_xp = excluded.streak_xp,
        answered_at = now();

  select
    count(*) filter (where is_correct is not null)::integer,
    count(*) filter (where is_correct is true)::integer,
    coalesce(sum(greatest(xp_earned - streak_xp, 0)), 0)::integer,
    coalesce(sum(streak_xp), 0)::integer,
    coalesce(sum(xp_earned), 0)::integer,
    coalesce(max(streak_count), 0)::integer
  into v_answered_count, v_correct_count, v_answer_xp_total,
       v_streak_xp_total, v_total_xp, v_max_streak
  from public.practice_attempt_answers
  where attempt_id = p_attempt_id;

  return jsonb_build_object(
    'already_answered', false,
    'is_correct', v_correct,
    'streak_count', v_streak_count,
    'answer_xp', v_answer_xp,
    'streak_xp', v_streak_xp,
    'answered_count', v_answered_count,
    'correct_count', v_correct_count,
    'answer_xp_total', v_answer_xp_total,
    'streak_xp_total', v_streak_xp_total,
    'total_xp', v_total_xp,
    'max_streak', v_max_streak
  );
end;
$function$



revoke all on function private.check_practice_answer_server(uuid, uuid, uuid, jsonb, text) from public, anon, authenticated;
grant execute on function private.check_practice_answer_server(uuid, uuid, uuid, jsonb, text) to service_role;
revoke all on function public.check_practice_answer_server(uuid, uuid, uuid, jsonb, text) from public, anon, authenticated;
grant execute on function public.check_practice_answer_server(uuid, uuid, uuid, jsonb, text) to service_role;
revoke all on function public.finish_practice_quiz_attempt(uuid) from public, anon;
grant execute on function public.finish_practice_quiz_attempt(uuid) to authenticated;
