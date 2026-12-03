# TKA Platform — System overview

## Evidence baseline and scope

This developer-facing architecture map is based on main commit `7e932d1b1673906141fa492274a5a21c124d64bf`, reviewed on 2026-12-03. It is a source-level map, not a claim that every database object, policy, or runtime setting has been rechecked today. Use the evidence labels at the end of this document.

The pagination/cache standard is a target for incremental implementation; it must not be mistaken for a feature already implemented on every page.

## System context

TKA Platform provides:
- teacher/admin workspace for accounts, exams, questions, content, practice banks, results, and operational settings;
- student workspace for published materials, announcements, practice, games, and CBT;
- Next.js routes, client components, and API handlers;
- Supabase Auth, Postgres, Row Level Security, database functions, and Storage;
- external media providers and Google Drive integration where configured;
- Vercel hosting and deployment.

## Domain map

```mermaid
flowchart TD
  AUTH[Supabase Auth] --> PROFILE[profiles]
  PROFILE --> ADMIN[Teacher / Admin workspace]
  PROFILE --> STUDENT[Student workspace]
  ADMIN --> EXAM[Exam and question authoring]
  EXAM --> CBT[CBT session]
  CBT --> ANSWERS[Atomic answer persistence]
  ANSWERS --> RESULTS[Results and manual grading]
  ADMIN --> CONTENT[Materials and announcements]
  CONTENT --> PUBLIC[Published catalog and detail pages]
  ADMIN --> MEDIA[Question media]
  STUDENT --> PHOTO[Private answer photos]
  STUDENT --> PRACTICE[Practice / Maze / Flashcard]
  PRACTICE --> REWARD[XP / badges / leaderboard]
  ADMIN --> PINS[Homepage pin management]
  PINS --> PUBLIC
  DB[(Postgres / RLS / RPC)] --- EXAM
  DB --- ANSWERS
  DB --- RESULTS
  DB --- CONTENT
  DB --- PRACTICE
  STORAGE[(Supabase Storage private bucket)] --- PHOTO
  MEDIA --- PROVIDER[Configured media provider / Drive where enabled]
```

This is a domain dependency map, not an exhaustive call graph. Question-media provider depends on its upload path and configuration; student answer photos are a separate private Supabase Storage flow.

## Identity and trust boundaries

Auth identity and the `profiles` row are related but distinct records. At the reviewed source baseline, `requireTrustedAdmin()` verifies the Auth session, then reads `profiles.role` through a service-role client and permits `admin` or `teacher`. Trusted provisioning routes additionally enforce same-origin mutation checks. The browser-side admin layout is a navigation/UI gate, not a replacement for server authorization or database RLS.

All teachers/admins are intended to have global management rights. Class assignment is only a filter and work-prioritization hint; it must never become a permission boundary or prevent collaboration across classes. Rekap Nilai's inspected route/helper was source-verified to follow this global role contract; this does not prove every API or RLS boundary across the application.

The older `docs/SECURITY-HARDENING-REVIEW.md` describes an `ADMIN_USER_IDS` allowlist and conflicts with the current helper at this baseline. Preserve it as historical context; do not treat it as current helper behavior.

## Feature domains and source map

| Domain | Entry/UI source | Server/API and data source | Evidence boundary |
|---|---|---|---|
| Identity and trusted teacher/admin access | `app/admin/layout.tsx` | `lib/supabase/server.ts`; `lib/supabase/trusted-admin.ts`; `app/api/admin/users/route.ts`; `app/api/admin/users/bulk/route.ts`; `profiles.role`; Auth/profile triggers | Helper is VERIFIED-SOURCE at baseline. Trigger/policy state requires environment-labelled VERIFIED-DB evidence. |
| Exam authoring and CBT | `app/admin/exams/[id]/questions/page.tsx`; `app/exam/[id]/page.tsx` | `public.save_exam_answer_patches`; `supabase/migrations/20261203090000_save_exam_answer_patches_atomically.sql`; exam/session/answer records | RPC/source is VERIFIED-SOURCE. Production deployment/browser checks are separately recorded VERIFIED-RUNTIME; migration history alone is not runtime proof. |
| Rich-text question editing and media | `components/editor/RichTextEditor.tsx`; `components/editor/EditorToolbar.tsx` | Google Drive connect/callback/upload routes; `lib/google-drive/token-encryption.ts` | Routes/editor are VERIFIED-SOURCE. Drive route existence does not prove every question image is stored in Drive. |
| Results and grading | `app/admin/exam/[id]/results/page.tsx`; `components/MathRenderer.tsx` | Exam questions, sessions, answers; `teacher_score`, `teacher_bonus`, `bonus_points`, `score_override` | Inspected code is VERIFIED-SOURCE. Historical question snapshots/versioning remain UNVERIFIED. |
| Practice, Maze, Flashcard | `app/admin/practice/page.tsx`; Maze/Flashcard engines | `app/api/admin/practice/question-bank/route.ts`; `get_admin_practice_question_bank`; practice attempt/reward paths | API/RPC call is VERIFIED-SOURCE. Exact DB ACL/RLS and every reward writer require separate evidence. |
| XP, badges, leaderboard | Activity reward paths and profile/leaderboard UI | `add_user_xp`; profile XP/level/badges; leaderboard cache paths | Specific producers/readers are mapped in the project review. Complete badge authority and producer-to-cache coverage remain UNVERIFIED. |
| Accounts and admin content | `app/admin/peserta/[id]/page.tsx`; `app/admin/konten/page.tsx`; `app/admin/page.tsx` | Admin user APIs; `study_materials`; announcement/profile/Auth writes | Mapped source is VERIFIED-SOURCE. Direct browser content CRUD depends on database RLS. |
| Public content and pins | `app/materi/page.tsx`; `app/materi/[id]/page.tsx`; `app/pengumuman/[id]/page.tsx` | `lib/content-summary.ts`; `app/api/homepage-pins/route.ts`; public content queries and caches | Reader paths/publication gates/cache keys are mapped. Mutation-to-cache invalidation remains an explicit workstream. |
| Student answer photos | `components/exam/StudentAnswerPhotos.tsx` | `answer_images`; private `student-answer-photos` bucket; signed URL lifecycle | Component flow is VERIFIED-SOURCE. Bucket privacy/policies require environment-specific VERIFIED-DB evidence. |

Baseline for source claims: `7e932d1b1673906141fa492274a5a21c124d64bf`. A source path or RPC name is not proof that its DB object, policy, or runtime deployment is current.

## Cross-cutting data-loading standard

This is the intended default for new work and incremental optimization of existing pages:

1. **Paginate lists at the data source.** Fetch only the current page, not the entire collection and then slice it in the browser. The next page is requested only when the user selects **Selanjutnya**.
2. **Use deterministic ordering.** Every paged query needs a stable sort and a unique tie-breaker (usually the row ID) so records do not jump or repeat between pages. Prefer cursor/keyset pagination for large or frequently changing lists; use offset/range pagination where appropriate and bounded.
3. **Avoid unnecessary total counts.** Do not request an exact count on every page load unless the UI truly needs it. Prefer next-page availability or a count fetched only when required.
4. **Cache relatively stable data.** Cache reference lists, configuration, published/static summaries, and other data that changes infrequently. Give each cache a clear scope, freshness rule, and owner.
5. **Invalidate narrowly after writes.** After a successful mutation, update the affected row/list/cache key only. Do not refresh unrelated tabs, the whole dashboard, or all Supabase data.
6. **Provide manual refresh where useful.** Refresh revalidates the current data scope and relevant cache, shows loading/error feedback, and prevents duplicate concurrent refreshes. It supplements targeted automatic invalidation.
7. **Separate freshness classes.** CBT session state, answer writes, submission, grading changes, access decisions, and other correctness-sensitive data must not use stale shared cache for authoritative decisions or writes.
8. **Keep UI responsive.** Render cached/last-known data where safe, load the visible section first, and defer nonessential panels until requested or idle. Avoid a single page-load burst that fans out into many simultaneous Supabase queries.

For query patterns, cache scope, invalidation, and CBT exceptions, see [Data lifecycle](data-lifecycle.md).

## Critical product invariants

- Teachers/admins retain global rights; class assignment is not authorization.
- Blank essay/uraian is zero by default, but an explicit teacher score for an empty response is permitted and must be retained.
- Student answer photos remain private and ownership/session-bound; question media is a separate provider/security domain.
- Atomic CBT answer saving must preserve teacher grading fields and distinguish empty string from explicit null.
- Never change question schema/editor behavior without reviewing results, grading, and historical-answer behavior.
- Do not change XP award producers without reviewing profile/badge/leaderboard freshness and targeted invalidation.

## Evidence labels

- **VERIFIED-SOURCE:** confirmed in code at a stated commit.
- **VERIFIED-DB:** confirmed against a named Test/Production database with timestamp and object identity.
- **VERIFIED-RUNTIME:** exercised in a named environment with concrete test evidence.
- **RECORDED-HISTORICAL:** preserved from earlier evidence, not revalidated now.
- **UNVERIFIED:** required evidence unavailable.
- **DISCREPANCY:** evidence layers conflict and need resolution.

A build passing does not prove runtime correctness. A migration history row does not prove semantic equivalence. A code path does not prove that a database trigger, policy, bucket, or environment setting is deployed.
