# Grisan read-only question sync endpoint

Status: source staged on branch feat/grisan-readonly-question-sync. Not merged or deployed.

## Endpoint
GET /api/integrations/grisan/questions

- Auth: Authorization: Bearer <GRISAN_QUESTION_SYNC_TOKEN>
- Server-only secret: GRISAN_QUESTION_SYNC_TOKEN.
- Reads Production explicitly through createServiceRoleClient('prod'); callers cannot select the database target.
- Selects published exam packages only, maximum 100 packages per snapshot.
- Calls service-role-only RPC get_admin_exam_questions for each package. The RPC verifies that every question has a private answer-key mirror.
- Returns one complete snapshot; if any package has an incomplete private key mirror, the request fails closed and returns no partial question payload.
- No student profiles, attempts, answers, or credentials are selected.
- Cache-Control: no-store.

## Security invariants
- Do not grant the private answer-key RPC to anon or authenticated.
- Do not expose the service-role key to Grisan.
- Store the shared token only in server-side environment variables on both deployments.
- Rotate the shared token if exposed.
- Grisan must store answer keys only in its private server-side cache; never send keys to browsers.
- The endpoint is a full snapshot and must only be called manually or by a controlled sync job, not by polling.

## Deployment gate
Before merge/deploy:
1. Configure GRISAN_QUESTION_SYNC_TOKEN in the TKA Production server environment.
2. Configure the same token in Grisan server environment.
3. Verify current exam/question schema and RPC return shape against Production.
4. Run a synthetic auth failure test and a read-only authorized smoke test.
5. Confirm Vercel build and review diff.
6. Merge/deploy only after these gates pass.

No Production database writes or deployments are performed by this branch.
