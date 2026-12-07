# CBT Autosave Resilience — Operational Archive

Date: 2026-12-07
Branch: main
Scope: autosave recovery stability and placeholder write-path consolidation.

## Production change in this batch

1. Progressive autosave recovery backoff is no longer reset merely because the recovery read/reconciliation succeeded. It resets only after the complete persistence attempt returns without error. This avoids repeatedly returning to the initial 5-second delay during a prolonged write-side outage where reads continue to work.
2. Initial answer-row placeholders for eligible active sessions now use the existing `save_exam_answer_patches` RPC with `p_patches=[]` and `p_ensure_all=true`, rather than direct REST upsert batches. That RPC locks/verifies the session and inserts missing rows with conflict-ignore semantics. This removes a direct placeholder write bypass from the page's initialization path.

## Deliberate scope boundaries

- No new database function, table, column, policy, or migration.
- No change to CAS behavior, answer payload semantics, scoring, completion, force-submit, proctor event handling, or 24-hour completed-session recovery.
- Placeholder ensure-all is invoked only for ongoing sessions or paused sessions whose force-submit state is requested. It is not invoked for completed sessions or ordinary paused sessions because the production RPC's allowed-state contract does not authorize ensure-all there.
- Existing local journal and recovery reconciliation remain in place.

## Evidence and known risks

- The client recovery probe reconciles remote answer state and then initiates a write worker if local pending edits remain.
- Before this change, the probe reset retry attempt count before that subsequent write had succeeded. A write failure could therefore restart the progressive schedule at its first delay.
- The page previously performed placeholder inserts via direct `answers.upsert`, independent of the session-locked answer RPC.
- This change narrows that bypass but is not a global server-enforced admission gate. A direct RPC client can still bypass a cooperative browser-level breaker.

## Circuit breaker architecture (design; NOT implemented in this commit)

- Targeted/local recovery, global cooperative admission, optional best-effort DB actuator, and controlled recovery remain separate.
- Upstash is coordination only; answer data stays in PostgreSQL.
- PGRST003 / systemic 5xx / connectivity errors can contribute to pressure signals. CAS SQLSTATE 40001 alone must not open a global breaker.
- Full breaker must be labeled cooperative unless every relevant client write path is mediated by an authoritative gate.
- Do not claim termination capability when backend connection slots are exhausted; reserved superuser slots are not proven available to application credentials.
- No arbitrary PID termination; only DB-verified allowlisted blockers, with protected roles and audit.
- Completion, force-submit, proctoring, local answer journal, CAS, and recovery semantics remain safety invariants.

## Validation status

- Source change committed directly to main with GitHub Contents API.
- Vercel production build/deployment status is tracked separately in the work log.
- No local build/test was possible in this environment because outbound GitHub cloning was unavailable. Vercel build is the deployment gate; runtime CBT smoke test remains necessary.
- This archive intentionally does not claim that a global Circuit Breaker or emergency termination controller has been implemented.
