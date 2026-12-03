-- Save only explicitly changed answer fields and serialize writes with session completion.
-- SECURITY DEFINER is required because authenticated users intentionally lack direct
-- SELECT on questions. The function checks auth.uid() and locks only that user's session;
-- execution is revoked from PUBLIC/anon and granted only to authenticated.
create or replace function public.save_exam_answer_patches(
  p_session_id uuid,
  p_patches jsonb default '[]'::jsonb,
  p_ensure_all boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog
as $function$
declare
  v_session public.exam_sessions%rowtype;
  v_patch jsonb;
  v_answer jsonb;
  v_expected jsonb;
  v_question_id uuid;
  v_saved integer := 0;
  v_ensured integer := 0;
  v_rows integer;
begin
  if auth.uid() is null then
    raise exception 'not_authorized' using errcode = '42501';
  end if;

  if p_session_id is null then
    raise exception 'session_id_required' using errcode = '22023';
  end if;

  if p_patches is null or jsonb_typeof(p_patches) <> 'array' then
    raise exception 'patches_must_be_array' using errcode = '22023';
  end if;

  if jsonb_array_length(p_patches) > 100 then
    raise exception 'too_many_answer_patches' using errcode = '22023';
  end if;

  -- This is the same session-row lock used by complete_exam_session_server.
  -- A save either commits before completion, or observes the completed state and fails.
  select *
    into v_session
    from public.exam_sessions s
   where s.id = p_session_id
     and s.user_id = auth.uid()
   for update;

  if not found then
    raise exception 'session_not_found' using errcode = 'P0002';
  end if;

  if not (
    v_session.status::text = 'ongoing'
    or (
      v_session.status::text = 'paused'
      and coalesce(v_session.force_submit_state::text, '') = 'requested'
    )
  ) then
    raise exception 'session_not_active' using errcode = '55000';
  end if;

  -- Ensure every question has an answer row without replacing an existing answer
  -- or any teacher grading fields. This includes blank essay/uraian rows.
  if coalesce(p_ensure_all, false) then
    insert into public.answers (
      session_id,
      question_id,
      user_answer,
      selected_option,
      selected_answers,
      is_flagged
    )
    select
      p_session_id,
      q.id,
      null,
      null,
      null,
      false
    from public.questions q
    where q.exam_id = v_session.exam_id
    on conflict (session_id, question_id) do nothing;

    get diagnostics v_ensured = row_count;
  end if;

  for v_patch in
    select value from jsonb_array_elements(p_patches)
  loop
    v_answer := null;
    v_expected := null;

    if jsonb_typeof(v_patch) <> 'object'
       or not (v_patch ? 'question_id') then
      raise exception 'invalid_answer_patch' using errcode = '22023';
    end if;

    begin
      v_question_id := (v_patch ->> 'question_id')::uuid;
    exception when invalid_text_representation then
      raise exception 'invalid_question_id' using errcode = '22023';
    end;

    if not exists (
      select 1
        from public.questions q
       where q.id = v_question_id
         and q.exam_id = v_session.exam_id
    ) then
      raise exception 'question_not_in_exam' using errcode = '42501';
    end if;

    if not (v_patch ? 'answer') and not (v_patch ? 'is_flagged') then
      raise exception 'empty_answer_patch' using errcode = '22023';
    end if;

    if v_patch ? 'answer' then
      v_answer := v_patch -> 'answer';
      v_expected := v_patch -> 'expected_answer';
      if not (v_patch ? 'expected_answer')
         or jsonb_typeof(v_answer) <> 'object'
         or not (v_answer ? 'user_answer')
         or not (v_answer ? 'selected_option')
         or not (v_answer ? 'selected_answers')
         or jsonb_typeof(v_expected) <> 'object'
         or not (v_expected ? 'user_answer')
         or not (v_expected ? 'selected_option')
         or not (v_expected ? 'selected_answers') then
        raise exception 'invalid_answer_fields' using errcode = '22023';
      end if;

      if jsonb_typeof(v_answer -> 'user_answer') not in ('string', 'null')
         or jsonb_typeof(v_answer -> 'selected_option') not in ('string', 'null')
         or jsonb_typeof(v_expected -> 'user_answer') not in ('string', 'null')
         or jsonb_typeof(v_expected -> 'selected_option') not in ('string', 'null') then
        raise exception 'invalid_answer_value_type' using errcode = '22023';
      end if;
    end if;

    if v_patch ? 'is_flagged'
       and (
         not (v_patch ? 'expected_is_flagged')
         or jsonb_typeof(v_patch -> 'is_flagged') <> 'boolean'
         or jsonb_typeof(v_patch -> 'expected_is_flagged') <> 'boolean'
       ) then
      raise exception 'invalid_flag_value' using errcode = '22023';
    end if;

    -- A missing row is recreated as a blank placeholder first. ON CONFLICT DO NOTHING
    -- is essential: it must never replace an existing answer or teacher grade.
    insert into public.answers (
      session_id,
      question_id,
      user_answer,
      selected_option,
      selected_answers,
      is_flagged
    ) values (
      p_session_id,
      v_question_id,
      null,
      null,
      null,
      false
    )
    on conflict (session_id, question_id) do nothing;

    -- Update only fields explicitly changed in this tab. A flag-only change cannot
    -- overwrite a newer answer, and an answer-only change cannot reset the flag.
    update public.answers a
       set user_answer = case
             when v_patch ? 'answer' then
               case when jsonb_typeof(v_answer -> 'user_answer') = 'null'
                    then null else v_answer ->> 'user_answer' end
             else a.user_answer
           end,
           selected_option = case
             when v_patch ? 'answer' then
               case when jsonb_typeof(v_answer -> 'selected_option') = 'null'
                    then null else v_answer ->> 'selected_option' end
             else a.selected_option
           end,
           selected_answers = case
             when v_patch ? 'answer' then
               case when jsonb_typeof(v_answer -> 'selected_answers') = 'null'
                    then null else v_answer -> 'selected_answers' end
             else a.selected_answers
           end,
           is_flagged = case
             when v_patch ? 'is_flagged' then (v_patch ->> 'is_flagged')::boolean
             else a.is_flagged
           end
     where a.session_id = p_session_id
       and a.question_id = v_question_id
       and case when v_patch ? 'answer' then (
         a.user_answer is not distinct from
           case when jsonb_typeof(v_expected -> 'user_answer') = 'null'
                then null else v_expected ->> 'user_answer' end
         and a.selected_option is not distinct from
           case when jsonb_typeof(v_expected -> 'selected_option') = 'null'
                then null else v_expected ->> 'selected_option' end
         and a.selected_answers is not distinct from
           case when jsonb_typeof(v_expected -> 'selected_answers') = 'null'
                then null else v_expected -> 'selected_answers' end
       ) else true end
       and case when v_patch ? 'is_flagged'
         then a.is_flagged is not distinct from (v_patch ->> 'expected_is_flagged')::boolean
         else true end;

    get diagnostics v_rows = row_count;
    if v_rows <> 1 then
      raise exception 'answer_conflict' using errcode = '40001';
    end if;

    v_saved := v_saved + 1;
  end loop;

  return jsonb_build_object(
    'success', true,
    'saved_patches', v_saved,
    'inserted_placeholders', v_ensured
  );
end;
$function$;

revoke all on function public.save_exam_answer_patches(uuid, jsonb, boolean) from public, anon;
grant execute on function public.save_exam_answer_patches(uuid, jsonb, boolean) to authenticated;
