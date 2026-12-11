# Data lifecycle, pagination, and cache policy

## Purpose and status

This document connects data writers, persisted records, readers, cache behavior, and downstream dependencies. It defines the default loading standard for keeping the website responsive and reducing unnecessary Supabase work.

The pagination/cache rules below are an **architecture standard for incremental implementation**. They are not a claim that every existing page already follows them. Existing CBT and grading behavior is protected; optimization must be introduced in bounded domains and regression-tested.

## Data loading principles

### 1. Page data instead of loading whole collections

For any list that can grow, request one bounded page from Supabase/API:
- Load the first page when the list is opened.
- Load the next page only after the user selects **Selanjutnya**.
- Do not fetch all rows and then paginate only in the browser.
- Keep page size appropriate to the screen and payload; avoid a universal large limit.
- Preserve filters and sort order when moving between pages.
- Use stable ordering with a unique tie-breaker (for example, `created_at DESC, id DESC`).
- Prefer cursor/keyset pagination for large or frequently changing collections. Use range/offset pagination for bounded lists where it remains predictable.
- Do not issue an exact total count on every page unless the interface needs it. A next-page indicator is often enough.

When records can be inserted/deleted while paging, define whether the UI uses a stable snapshot/cursor or accepts a live list. Prevent duplicate/missing rows where practical; reset the cursor when filters or sort order change.

### 2. Cache data that does not change often

Good cache candidates:
- reference/master lists and static configuration;
- published material/announcement summaries;
- lists whose contents change infrequently;
- derived summaries that are expensive but have a clear invalidation path.

Cache requirements:
- Define a query/cache key using data domain, authenticated user/role where relevant, filters, sort, and page/cursor.
- Never share private user/session data across identities.
- Record the cache owner, freshness/TTL, stale behavior, and invalidation triggers.
- Prefer cache-first with safe revalidation for noncritical read-only data.
- Keep last-known-good data visible when a refresh fails, while clearly showing stale/error state.
- Do not create many overlapping cache layers for the same dataset without a reason.

### 3. Update only the affected data after a successful mutation

After create/update/delete succeeds:
- update or invalidate only the affected record and list/query keys;
- patch the current visible row optimistically only when rollback/error handling is safe;
- update counts or derived summaries only if they depend on the changed record;
- do not refetch unrelated dashboard tabs, all list pages, or the full homepage;
- invalidate the affected page and relevant summary key if the mutation changes sort position, filter membership, publication status, or aggregate values.

A failed write must not be presented as saved and must not permanently poison the cache. Reconcile from the server when optimistic state is uncertain.

### 4. Manual refresh is a scoped fallback

Add a manual refresh control where users benefit from checking for external or concurrent changes. It should:
- refresh only the current domain/filter/page or explicitly selected section;
- revalidate the relevant cache without discarding unrelated cached data;
- prevent concurrent duplicate refresh requests;
- show last-updated/loading/error state;
- retain last-good data if refresh fails;
- not poll continuously or become a substitute for correct mutation invalidation.

### 5. Data freshness classes

| Class | Examples | Default behavior |
|---|---|---|
| Correctness-critical / live | CBT session ownership/status, answer writes, submit/force-submit, grading writes, authorization decisions | Authoritative server/database read/write; no stale shared cache for decisions or writes. |
| Frequently changing operational | Live exam monitor, pending work, current activity counts | Bounded query, deliberate refresh cadence or user refresh, in-flight guard, last-good data. Avoid loading all supporting data on every page render. |
| Relatively stable | Published catalog pages, reference data, configuration, subtest lists, static labels | Cache-first with explicit freshness/TTL and targeted invalidation on successful changes. |
| Derived/aggregate | XP leaderboard, dashboard summaries, counts | Cache/compute deliberately; invalidate only when a contributing record changes. Verify all producer paths. |
| Large historical lists | Exam sessions, student histories, answer/result lists, audit/history views | Server-side pagination, selected columns, stable ordering, filters pushed to the query, no unbounded client-side collection load. |

## Feature lifecycle and dependencies

### Identity and account provisioning

1. User authenticates through Supabase Auth.
2. The profile lifecycle associates the Auth user with `public.profiles`.
3. Trusted teacher/admin provisioning uses server-side authorization and service-role operations; role assignment is not delegated to arbitrary client metadata.
4. Account/profile updates and Auth credential updates are separate operations. A partial failure can leave profile metadata updated while the Auth password remains unchanged; reconcile this explicitly until the workflow is made atomic.

Sources: `app/api/admin/users/route.ts`, `app/api/admin/users/bulk/route.ts`, `app/admin/layout.tsx`, `lib/supabase/trusted-admin.ts`. Auth trigger and role-guard status must be cited with environment-specific inspection evidence.

### Exam authoring to student results

1. Teacher creates or edits an exam and question definitions.
2. Student starts a session linked to the exam.
3. Answer patches are saved through `public.save_exam_answer_patches`, which verifies authenticated ownership and question membership and serializes writes with session completion.
4. Session recovery/completion must not replace newer server answers with stale local state.
5. Results read session answers and grading data. Current question definitions may affect historical interpretation unless a snapshot/version mechanism is present.
6. Teachers may explicitly score an empty essay/uraian response. Empty essay default remains zero; explicit teacher score must not be erased.

Critical fields to preserve: `teacher_score`, `teacher_bonus`, `bonus_points`, `score_override`, answer flags, and existing answer values.

### Student answer photos

The student component compresses images in the browser, uploads to the private `student-answer-photos` bucket using a `userId/sessionId/questionId/fileId.jpg` path, inserts `answer_images` metadata, and creates a one-hour signed URL. If metadata insertion fails, it attempts object cleanup; if metadata deletion succeeds but Storage removal fails, a possible orphan object remains. Component behavior is source-verified; bucket policies require environment-specific DB evidence.

### Question media

Question images and rich content are authored through the question editor and uploaded using the configured media flow. Google Drive connect/callback/upload routes exist, but their existence does not prove every question image uses Drive. Provider fallback and timeout behavior may create orphaned or duplicate remote files; this is a recorded risk, not a confirmed incident. Keep question media separate from private student answer photos.

### Practice and rewards

Practice, Maze, and Flashcard produce attempts and reward events. The complete lifecycle is activity → persisted attempt/result → XP/badge update → profile/leaderboard read → cache refresh. Verify each producer and reward RPC together. Badge authority, idempotency, and full cache invalidation coverage remain open until their exact paths and DB ACLs are verified.

### Content and homepage

Admin content changes flow through database writes and RLS. Publication status determines whether student-facing catalog/detail pages can read a row. Homepage announcements, materials, and pins have separate query paths and cache layers. A successful database write does not guarantee every browser cache is invalidated; map each mutation to only the affected keys.

## Source and evidence reference

| Domain | Source paths / symbols | Data / policy reference | Evidence status |
|---|---|---|---|
| Identity/access | `lib/supabase/trusted-admin.ts`; admin user APIs; Rekap Nilai access helper/route | `profiles.role`; `handle_new_user()`; `prevent_profile_role_escalation()` | Source helper VERIFIED-SOURCE; Auth trigger/role guard VERIFIED-DB only for named environment checks. Whole-app API/RLS parity is not claimed. |
| CBT | `app/exam/[id]/page.tsx`; `save_exam_answer_patches`; `20261203090000_save_exam_answer_patches_atomically.sql` | `exam_sessions`, answer data, exam/question relations | Source and previously recorded Production/runtime checks; verify current deployment only when source changes or an incident requires it. |
| Photos | `components/exam/StudentAnswerPhotos.tsx` | `answer_images`; private `student-answer-photos`; owner/session/question policies | Component source verified; Production policy evidence is separately recorded; Test bucket/policy state was absent in the 2026-12-03 preflight. |
| Question media | `RichTextEditor.tsx`; Google Drive connect/callback/upload; `token-encryption.ts` | Provider-specific metadata and encrypted token record | Route/helper source verified; actual provider per saved question and cleanup completeness remain UNVERIFIED. |
| Results | `app/admin/exam/[id]/results/page.tsx`; `MathRenderer.tsx` | question/answer/session score fields | Source verified; historical snapshot/version strategy UNVERIFIED. |
| Practice/XP | `app/admin/practice/page.tsx`; `app/practice/[id]/page.tsx`; `app/api/practice/check/route.ts`; question-bank API; Maze/Flashcard engines; `get_admin_practice_question_bank`; `add_user_xp`; `check_practice_answer_server` | attempts, profile XP/badges, private answer-key data | Practice answer-check optimization source verified and production deployment READY (2026-12-11); signed-in student end-to-end/perceived-latency test NOT CHECKED. Exact DB ACL, all badge writers and complete invalidation remain open. |
| Content/pins | material/announcement pages; `content-summary.ts`; `homepage-pins/route.ts` | `study_materials`, announcements, pin records/policies | Reader/source verified; exact write policy and runtime cache freshness remain open. |

Do not fill unknown cells by guessing. Use `UNVERIFIED` or `NOT CHECKED IN THIS REVIEW` when an object, policy, or runtime behavior has not been inspected at the named environment and baseline.

## Failure and reconciliation

Record partial writes, retry behavior, cleanup attempts, and idempotency keys where available. Do not assume a multi-request UI save is transactional. For cleanup, identify exact synthetic/test records and introduced objects; never use broad truncation or indiscriminate deletion.

## Incremental implementation order

1. Protect CBT answer persistence, submission, and grading invariants; do not add shared stale cache to this path.
2. Apply pagination to the largest historical lists and admin directories, using bounded server-side queries and stable ordering.
3. Cache relatively stable reference/content data with scoped keys and explicit freshness.
4. Connect each successful mutation to targeted invalidation/update for only its dependent list and summaries.
5. Add scoped manual refresh controls where users need reconciliation.
6. Measure query count, payload size, page response time, and Supabase load before tuning page size or TTL further.
7. Extend to other domains in small batches with regression checks; do not refactor all data loaders at once.


## Practice answer feedback responsiveness — 2026-12-11

**Status: DEPLOYED / READY (Production, main).** This is a focused UX/network round-trip reduction, not a redesign of practice scoring or reward logic.

- Baseline commits: migration/API/UI changes were committed sequentially on `main`; application commit `e26749bee4e350ebc1676b7e54490fac0f839d91`.
- Database: Supabase project `twjdguiihtettgfwpivg` (Primary). Migration `supabase/migrations/20261211090000_return_practice_feedback_in_single_rpc.sql`, commit `f87e61f891ceae2c46a21e02f572e0bcb7780902`, applied successfully. It wraps the existing private scoring RPC and includes the answer key/explanation fields in the same response.
- API: `app/api/practice/check/route.ts`, commit `799fb6de922f0f9a164bb3ecb43f6fbbc1eee80b`. Removed the sequential second feedback RPC; the route now uses the single RPC result.
- UI: `app/practice/[id]/page.tsx`, commit `e26749bee4e350ebc1676b7e54490fac0f839d91`. The selected answer receives immediate visual acknowledgement while the server check is pending; authoritative correctness/feedback still comes from the server.
- Production deployment: Vercel deployment `dpl_C4fUE7os5MrcVFVhzgEqUhuRqUYY`, URL `https://grisan-drrcffdp8-heins14.vercel.app`, state **READY**, target **production**, alias includes `https://grisan.vercel.app`. Commit SHA matches the deployed UI commit.
- Build evidence: Vercel reported successful compilation and the deployment reached READY.
- Preserved behavior: existing score/reward RPC remains the authority; no client-side score bypass was introduced; CBT flow was not changed.
- Not yet verified: signed-in student end-to-end interaction, measured before/after latency, and game feel under real network conditions. A READY build confirms deployment, not experiential QA.
- Follow-up: perform one normal practice run as a student on Production (select answer, observe immediate selection highlight, then server correctness/explanation and XP/progress). Only reopen code if an actual regression or measurable delay is observed.

## Instant Practice feedback — 2026-12-11

**Status: CODE DEPLOYED / READY (Production, main); student end-to-end QA still pending.**

The follow-up request explicitly chose truly immediate answer feedback for Practice, accepting that answer keys are present in the browser during a Practice session. This is limited to the Practice page; CBT remains server-checked and unchanged.

- `app/api/practice/learning-content/route.ts`: the authenticated Practice content request now also loads quiz answer-key and explanation fields for the three auto-graded types (multiple choice, complex multiple choice, and true/false matrix). Quiz questions are queried with the user's existing Supabase session so the existing question-access rules continue to apply. No database migration or new table was added.
- `app/practice/[id]/page.tsx`: the page loads question keys before the session begins and evaluates answers locally on selection/check. Correct/wrong feedback, explanation, and game reaction appear without waiting for a network response. Answer persistence and authoritative XP totals are sent to the existing server RPC in a serialized background queue.
- Skip and finish actions wait for pending answer writes so the server's answer order, streak calculation, and final score do not race ahead of queued answers. If a background save fails, the UI reports the issue and prevents finishing with unsaved answers.
- Main commits: `6fad875714cd7f0b04f5f9f1042aed46b0cd9582` (instant local evaluation and preload), `fac28e06bae63c79c78c8f4803e0778692b6cef5` (ordered answer persistence and finish wait), `f41f9e3aa37a3b02f6e26ca5b95a1595ecb82e8c` (preserve session/RLS access for quiz questions).
- Production deployment: `dpl_26EZGAk6HW4ewYpjLDkKyN2q696d`, URL `https://grisan-q2ml7e03q-heins14.vercel.app`, state **READY**, target **production**, commit `f41f9e3aa37a3b02f6e26ca5b95a1595ecb82e8c`.
- Build: Vercel production build reached READY; compilation succeeded and TypeScript completed without a reported error.
- Trade-off: answer keys are visible in the browser's network payload/runtime for Practice users. This is intentional and accepted for immediate local evaluation. It is not exposed through the CBT route by this change.
- Not yet verified: a signed-in student completing a real Practice session, including all three question types, skipped-question review, XP/streak persistence, and final score after rapid answers. READY confirms the production build, not full gameplay QA.

### Optional automatic next question — 2026-12-11

- Added an optional checkbox on the Practice page: **“Langsung muat soal berikutnya”**.
- Default is **unchecked/off**, preserving the existing manual **Selanjutnya** flow.
- When enabled, after an answer is evaluated instantly, the next available question loads automatically after a short 0.9-second reaction window so the student can briefly see correct/wrong feedback and XP.
- The option also advances through remaining skipped-question review items; it does not auto-advance when there is no next question to show.
- Scope is Practice only. CBT pages, CBT answer validation, scoring, and exam flow are unchanged.
- Code commit: `e05c114d011e109b19b10b51c3d64444ab5d4077` (`app/practice/[id]/page.tsx`).
- QA still required: test checkbox default-off, manual next, auto-next for PG/PG Kompleks/Benar-Salah, last question, and skipped-question review as a signed-in student.



### Practice loading recovery and saved-session resume — 2026-12-11

**Incident found in Production runtime logs:** `/api/practice/learning-content` returned PostgreSQL `42501 permission denied for table questions` because the authenticated Data API role did not have SELECT privilege. The page therefore failed before starting a quiz attempt.

- The authenticated server endpoint now reads Practice questions through its server-side service-role client after verifying the signed-in user and the requested exam. Answer keys remain limited to the Practice learning-content endpoint; CBT routes are unchanged.
- The endpoint can optionally load an existing `practice_attempts` row owned by the signed-in user, with status `in_progress`, and its saved `practice_attempt_answers`. It does not expose another user's attempt.
- Practice quiz page now restores the saved attempt, answered/correct counts, XP/streak, skipped questions, and continues from the next unanswered question. It keeps using the existing answer-check and finish RPCs.
- Added **Simpan & Keluar**. It waits for queued answer writes before returning to the Practice hub. If a pending complex/matrix choice has not been checked, the student is warned that this unfinished selection is not yet saved. A failed background write prevents exit and reports the connection issue.
- Practice hub now lists resumable quiz attempts with a **Lanjutkan Latihan** link. The existing `practice_attempts` and `practice_attempt_answers` tables are reused; no new table, column, or migration was added.
- Changes are limited to Practice. CBT pages, CBT answer persistence, exam recovery, and CBT scoring were not edited.
- Code commits: `0a4bc0820337efcd0ea8a12801d707eddcbc7240` (server content access + resume payload), `7f0444cf45b1a92bdaffa157d55a90a4b106354e` (Practice save/restore UI), `1e6cf0c82b528b38524c7c3c6f4042353b3c1b84` (Practice hub continue link).
- QA still required: signed-in student test of fresh load, save & exit, continue link, previously answered/skipped question recovery, XP/streak, and final completion. Production build READY alone is not gameplay verification.


### Hide completed/scored Practice attempts from saved list — 2026-12-11

- Follow-up review found that the saved-list query relied on `status = in_progress` alone. The Practice hub now also reads `score` and `completed_at`, and applies an explicit client-side guard: only attempts still marked `in_progress`, with no completion timestamp and no positive saved score, remain resumable.
- Any completed attempt or stale in-progress row that already has a score is hidden from **Latihan Tersimpan**. The completed result remains in the existing Practice history/score area; this is a display filter, not deletion of completed records.
- The existing two-items-per-page pagination, per-item delete, and clear-all controls remain unchanged. No database migration or table change.
- Code commit: `de5e9b06e923d7f912f8db322bb7b6893f304f38`.
- Deployment and QA status to be appended after Vercel check. Verify a completed/scored attempt disappears while a genuine zero-progress in-progress attempt remains resumable.


### Deployment check — completed-attempt filter — 2026-12-11

- Vercel production deployment for code commit `de5e9b06e923d7f912f8db322bb7b6893f304f38`: deployment `dpl_iuvJftbWpmz3Q2E9J358twf8ogwS`, URL `https://grisan-jbvq9buuh-heins14.vercel.app`.
- Checked build events: production compilation completed successfully (`Compiled successfully in 3.8s`); TypeScript check was still running at the last status poll. Deployment was still `BUILDING`, not yet confirmed READY at archive time.
- This archive-only follow-up commit will also trigger the configured automatic Production deployment from `main`; check the newest deployment after it is created before treating the change as live.
