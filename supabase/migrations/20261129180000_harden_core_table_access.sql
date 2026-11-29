-- Close public/anonymous access to CBT and practice data while retaining
-- authenticated student workflows and global teacher/admin management.
begin;

create or replace function public.is_teacher_or_admin()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.role::text in ('admin', 'teacher')
  );
$$;

revoke all on function public.is_teacher_or_admin() from public, anon;
grant execute on function public.is_teacher_or_admin() to authenticated, service_role;

drop policy if exists "Public Read Questions" on public.questions;
drop policy if exists "Public Write Questions" on public.questions;
drop policy if exists "Soal dapat dilihat oleh pengguna terautentikasi" on public.questions;

drop policy if exists "Akses Full Answers" on public.answers;
drop policy if exists "Akses Publik Answers" on public.answers;
drop policy if exists "Public Insert Answers" on public.answers;
drop policy if exists "Public Select Answers" on public.answers;
drop policy if exists "Siswa hanya akses jawaban miliknya" on public.answers;

drop policy if exists "Akses Full Exam Sessions" on public.exam_sessions;
drop policy if exists "Akses Publik Exam Sessions" on public.exam_sessions;
drop policy if exists "Public Insert Exam Sessions" on public.exam_sessions;
drop policy if exists "Public Read All Exam Sessions" on public.exam_sessions;
drop policy if exists "Public Select Exam Sessions" on public.exam_sessions;
drop policy if exists "Public Update Exam Sessions" on public.exam_sessions;
drop policy if exists "Siswa hanya akses sesi milik sendiri" on public.exam_sessions;

drop policy if exists "Students create own practice attempts" on public.practice_attempts;
drop policy if exists "Students own and admins read all practice attempts" on public.practice_attempts;
drop policy if exists "Students update own practice attempts" on public.practice_attempts;

revoke all on table public.questions from public, anon, authenticated;
revoke all on table public.answers from public, anon, authenticated;
revoke all on table public.exam_sessions from public, anon, authenticated;
revoke all on table public.practice_attempts from public, anon, authenticated;
revoke all on table public.practice_attempt_answers from public, anon, authenticated;
revoke select (correct_option, correct_answer, correct_answers, explanation)
  on table public.questions from public, anon, authenticated;

grant select (
  id, exam_id, question_text, image_url, options, difficulty, created_at,
  question_type, max_score, indicator, cognitive_level, target_x, target_y,
  maze_width, maze_height, start_x, start_y, obstacles, answer_mode,
  sort_order, review_status
) on table public.questions to authenticated;
grant insert, update, delete on table public.questions to authenticated;

grant select, insert, update, delete on table public.answers to authenticated;
grant select, insert, update, delete on table public.exam_sessions to authenticated;
grant select on table public.practice_attempts to authenticated;
grant select, insert, update, delete on table public.practice_attempt_answers to service_role;

create policy questions_authenticated_read
  on public.questions for select to authenticated
  using (true);

create policy questions_teacher_admin_all
  on public.questions for all to authenticated
  using (public.is_teacher_or_admin())
  with check (public.is_teacher_or_admin());

create policy answers_student_select_own
  on public.answers for select to authenticated
  using (
    exists (
      select 1 from public.exam_sessions s
      where s.id = answers.session_id and s.user_id = auth.uid()
    )
  );

create policy answers_student_insert_own
  on public.answers for insert to authenticated
  with check (
    exists (
      select 1 from public.exam_sessions s
      where s.id = answers.session_id
        and s.user_id = auth.uid()
        and (
          s.status::text = 'ongoing'
          or (s.status::text = 'paused' and s.force_submit_state = 'requested')
        )
    )
  );

create policy answers_student_update_own
  on public.answers for update to authenticated
  using (
    exists (
      select 1 from public.exam_sessions s
      where s.id = answers.session_id
        and s.user_id = auth.uid()
        and (
          s.status::text = 'ongoing'
          or (s.status::text = 'paused' and s.force_submit_state = 'requested')
        )
    )
  )
  with check (
    exists (
      select 1 from public.exam_sessions s
      where s.id = answers.session_id
        and s.user_id = auth.uid()
        and (
          s.status::text = 'ongoing'
          or (s.status::text = 'paused' and s.force_submit_state = 'requested')
        )
    )
  );

create policy answers_teacher_admin_all
  on public.answers for all to authenticated
  using (public.is_teacher_or_admin())
  with check (public.is_teacher_or_admin());

create policy exam_sessions_student_select_own
  on public.exam_sessions for select to authenticated
  using (user_id = auth.uid());

create policy exam_sessions_student_insert_own
  on public.exam_sessions for insert to authenticated
  with check (user_id = auth.uid() and status::text = 'ongoing');

create policy exam_sessions_teacher_admin_all
  on public.exam_sessions for all to authenticated
  using (public.is_teacher_or_admin())
  with check (public.is_teacher_or_admin());

create policy practice_attempts_student_or_teacher_read
  on public.practice_attempts for select to authenticated
  using (user_id = auth.uid() or public.is_teacher_or_admin());

create or replace function private.protect_answer_grading_fields()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
begin
  if coalesce(auth.role(), '') = 'authenticated'
     and not public.is_teacher_or_admin() then
    if tg_op = 'INSERT' then
      if not exists (
        select 1 from public.exam_sessions s
        where s.id = new.session_id
          and s.user_id = auth.uid()
          and (
            s.status::text = 'ongoing'
            or (s.status::text = 'paused' and s.force_submit_state = 'requested')
          )
      ) then
        raise exception 'not_authorized' using errcode = '42501';
      end if;
      new.points_earned := null;
      new.teacher_score := null;
      new.teacher_bonus := 0;
    else
      if new.session_id is distinct from old.session_id
         or new.question_id is distinct from old.question_id then
        raise exception 'answer_identity_immutable' using errcode = '42501';
      end if;
      new.points_earned := old.points_earned;
      new.teacher_score := old.teacher_score;
      new.teacher_bonus := old.teacher_bonus;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_answer_grading_fields on public.answers;
create trigger trg_protect_answer_grading_fields
before insert or update on public.answers
for each row execute function private.protect_answer_grading_fields();

create or replace function private.protect_student_exam_session_insert()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
begin
  if coalesce(auth.role(), '') = 'authenticated'
     and not public.is_teacher_or_admin() then
    if auth.uid() is null
       or new.user_id is distinct from auth.uid()
       or new.status::text <> 'ongoing'
       or new.score is not null
       or coalesce(new.total_correct, 0) <> 0
       or coalesce(new.bonus_points, 0) <> 0
       or new.score_override is not null
       or new.end_time is not null
       or new.submitted_at is not null
       or new.completed_at is not null
       or new.paused_at is not null
       or coalesce(new.paused_duration_seconds, 0) <> 0
       or coalesce(new.extra_time_seconds, 0) <> 0
       or new.force_submit_state is not null
       or new.force_submit_requested_at is not null
       or new.force_submit_deadline_at is not null
       or new.force_submit_request_id is not null
       or new.force_submit_responded_at is not null
       or coalesce(new.proctor_violation_count, 0) <> 0
       or coalesce(new.proctor_auto_paused, false) is true
       or new.proctor_pause_reason is not null
       or new.proctor_last_violation_at is not null then
      raise exception 'invalid_student_exam_session' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_student_exam_session_insert on public.exam_sessions;
create trigger trg_protect_student_exam_session_insert
before insert on public.exam_sessions
for each row execute function private.protect_student_exam_session_insert();

commit;
