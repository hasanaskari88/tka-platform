# Documentation maintenance

## Purpose

These documents are the developer-facing technical memory of the main TKA repository. They are not teacher/student help pages and do not replace source code, database inspection, or operational runbooks.

## When documentation must change

Update the affected architecture/lifecycle page whenever a change touches:
- routes, API handlers, server actions, auth gates, or role semantics;
- tables, columns, constraints, triggers, RPCs, migrations, RLS, or Storage;
- CBT persistence, completion, recovery, grading, or question schemas;
- list loading, pagination strategy, page size, query ordering, filters, or count behavior;
- cache keys, TTL/freshness, stale behavior, mutation invalidation, or manual refresh;
- practice attempts, XP, badges, leaderboard, or cache invalidation;
- content publication, pins, external providers, environment variables, or deployment behavior.

Update feature-specific changelogs where appropriate. Do not create another master register or duplicate archive.

## Evidence record format

For each material claim, record:
- status label;
- environment (if database/runtime);
- checked date/time;
- repository commit SHA;
- exact path and symbol, or database object identity;
- test command and result, if exercised;
- known limitation or remaining uncertainty.

Use the labels in [System overview](../architecture/system-overview.md). Keep historical observations when later evidence disagrees; add a dated correction and explain which evidence is authoritative for the current state.

## Data-loading and cache review checklist

For every new or modified list/read surface, record:
1. Is the query bounded at the database/API, or does it load the full collection?
2. What is the page/cursor size and what stable sort plus unique tie-breaker is used?
3. Does the next page load only after an explicit user action?
4. Is an exact total count genuinely required?
5. Is this data safe to cache? What is the cache key scope, freshness/TTL, and stale behavior?
6. Which exact successful mutations invalidate or patch this cache?
7. Does the write update only the affected row/list/summary, rather than refreshing unrelated domains?
8. Is manual refresh useful, scoped, guarded against duplicate requests, and visible to the user?
9. Does this data participate in CBT, authorization, or grading correctness and therefore require authoritative fresh reads/writes?
10. What query count, payload size, latency, and regression evidence supports the chosen design?

Never add a cache without a reliable invalidation story. Never solve stale UI by polling every page frequently. Manual refresh is supplemental, not the primary consistency mechanism.

## Change checklist

1. Identify affected feature domains and cross-feature dependencies before editing.
2. Record the pre-change commit and relevant database environment.
3. Make the smallest coherent change; avoid unrelated refactors.
4. Update affected docs in the same change set.
5. Validate links, source paths, Markdown, and Mermaid diagrams.
6. Run only relevant tests plus build/lint checks justified by the change; record exact commands and outcomes.
7. For DB changes, inspect migration semantics and environment parity before applying anything.
8. For runtime claims, exercise the named environment; never infer runtime success from build success.
9. Record the new commit SHA, verification state, remaining issues, and next bounded checkpoint.
10. Check deployment impact before pushing. Production branch writes require explicit authorization.

## Checkpoint format

- Baseline commit:
- Work completed:
- Domains reviewed:
- Evidence status:
- Files changed:
- Tests and outcomes:
- Database/environment changes:
- Deployment status:
- Open items:
- Next bounded task:

A continuation must start from the latest checkpoint and inspect only changed or unresolved areas. Do not repeat completed audits when relevant source and environment have not changed.

## Automation boundary

A lightweight CI check may later validate that documented source paths exist and flag a stale baseline SHA. It must not auto-rewrite semantic claims, connect to production databases, access secrets, apply migrations, or trigger deployments. Human review remains responsible for architecture meaning, authorization semantics, runtime behavior, and cross-feature dependencies.

## Branch and release safety

The main branch is connected to Production deployment. Documentation changes are still repository writes and may trigger a deployment. Verify branch protections, Vercel ignore/build settings, and deployment behavior before pushing. Keep documentation-only changes separate from application/database changes. Do not assume Markdown-only changes skip deployment.
