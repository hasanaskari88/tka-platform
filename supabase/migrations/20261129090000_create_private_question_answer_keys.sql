-- Phase 1 of question-key isolation.
-- This migration is intentionally additive: existing public.questions columns,
-- policies, and all current CBT/Practice callers remain unchanged.
-- Do not revoke public key access until every consumer has been migrated and tested.

create table if not exists private.question_answer_keys (
  question_id uuid primary key
    references public.questions(id) on delete cascade,
  correct_option text,
  correct_answer text,
  correct_answers jsonb,
  explanation text,
  updated_at timestamptz not null default now()
);

alter table private.question_answer_keys enable row level security;

revoke all on table private.question_answer_keys from public, anon, authenticated;
grant select, insert, update, delete on table private.question_answer_keys to service_role;

insert into private.question_answer_keys (
  question_id,
  correct_option,
  correct_answer,
  correct_answers,
  explanation,
  updated_at
)
select
  id,
  correct_option,
  correct_answer,
  correct_answers,
  explanation,
  now()
from public.questions
on conflict (question_id) do update
set
  correct_option = excluded.correct_option,
  correct_answer = excluded.correct_answer,
  correct_answers = excluded.correct_answers,
  explanation = excluded.explanation,
  updated_at = now();

create or replace function private.sync_question_answer_keys()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
begin
  if tg_op = 'DELETE' then
    delete from private.question_answer_keys
    where question_id = old.id;
    return old;
  end if;

  insert into private.question_answer_keys (
    question_id,
    correct_option,
    correct_answer,
    correct_answers,
    explanation,
    updated_at
  )
  values (
    new.id,
    new.correct_option,
    new.correct_answer,
    new.correct_answers,
    new.explanation,
    now()
  )
  on conflict (question_id) do update
  set
    correct_option = excluded.correct_option,
    correct_answer = excluded.correct_answer,
    correct_answers = excluded.correct_answers,
    explanation = excluded.explanation,
    updated_at = now();

  return new;
end;
$$;

revoke all on function private.sync_question_answer_keys() from public, anon, authenticated;

drop trigger if exists trg_sync_question_answer_keys on public.questions;
create trigger trg_sync_question_answer_keys
after insert or update of correct_option, correct_answer, correct_answers, explanation or delete
on public.questions
for each row
execute function private.sync_question_answer_keys();

comment on table private.question_answer_keys is
  'Private mirror of question answer keys and explanations. Stage 1 only; public.questions remains unchanged until all application consumers are migrated.';
