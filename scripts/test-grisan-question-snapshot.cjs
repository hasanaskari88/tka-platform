const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

async function main() {
  const { validateGrisanQuestionSnapshot } = await import("../lib/integrations/grisan-question-snapshot.mjs");
  const uuid = (tail) => "00000000-0000-4000-8000-" + String(tail).padStart(12, "0");
  const question = (id = uuid(1)) => ({ id, question_type: "multiple_choice", options: ["A", "B"], correct_option: "A" });
  const valid = { version: 1, packages: [{ id: uuid(100), title: "Paket terbit", target_mode: "BOTH", show_results: true, questions: [question()] }] };

  assert.equal(validateGrisanQuestionSnapshot(valid).ok, true);
  assert.equal(validateGrisanQuestionSnapshot(null).reason, "invalid-root");
  assert.equal(validateGrisanQuestionSnapshot({ version: 2, packages: [] }).reason, "unsupported-contract");
  assert.equal(validateGrisanQuestionSnapshot({ version: 1, packages: [] }).reason, "package-count");
  assert.equal(validateGrisanQuestionSnapshot({ version: 1, packages: [{ ...valid.packages[0], questions: [] }] }).reason, "invalid-package");
  assert.equal(validateGrisanQuestionSnapshot({ version: 1, packages: [{ ...valid.packages[0], id: "not-a-uuid" }] }).reason, "invalid-package");
  assert.equal(validateGrisanQuestionSnapshot({ version: 1, packages: [valid.packages[0], valid.packages[0]] }).reason, "duplicate-package");
  assert.equal(validateGrisanQuestionSnapshot({ version: 1, packages: [{ ...valid.packages[0], questions: [question(), question()] }] }).reason, "duplicate-question");
  assert.equal(validateGrisanQuestionSnapshot({ version: 1, packages: [{ ...valid.packages[0], questions: [{ id: "not-a-uuid", question_type: "multiple_choice" }] }] }).reason, "invalid-question");
  assert.equal(validateGrisanQuestionSnapshot({ version: 1, packages: Array.from({ length: 101 }, (_, i) => ({ id: uuid(i + 1000), title: "P", questions: [question(uuid(i + 2000))] })) }).reason, "package-count");
  assert.equal(validateGrisanQuestionSnapshot({ version: 1, packages: [{ id: uuid(100), title: "P", questions: Array.from({ length: 5001 }, (_, i) => question(uuid(i + 1))) }] }).reason, "question-count");
  const oversized = { version: 1, packages: [{ id: uuid(100), title: "P", questions: [{ ...question(), text: "x".repeat(8 * 1024 * 1024) }] }] };
  assert.equal(validateGrisanQuestionSnapshot(oversized).reason, "payload-size");

  const migration = fs.readFileSync(path.join(__dirname, "../supabase/migrations/20261225100000_grisan_question_sync_api.sql"), "utf8");
  const route = fs.readFileSync(path.join(__dirname, "../app/api/integrations/grisan/questions/route.ts"), "utf8");
  for (const fragment of ["e.is_published is true", "private.question_answer_keys", "v_package_count > 100", "v_question_count > 5000", "revoke all on function public.get_grisan_question_snapshot() from public, anon, authenticated", "grant execute on function public.get_grisan_question_snapshot() to service_role"]) {
    assert.ok(migration.includes(fragment), "SQL security/contract regression: " + fragment);
  }
  for (const fragment of ["timingSafeEqual", "GRISAN_QUESTION_SYNC_TOKEN", "createServiceRoleClient('prod')", "Cache-Control"]) {
    assert.ok(route.includes(fragment), "API security regression: " + fragment);
  }
  assert.ok(route.includes("await connection()"), "Cache Components request-time execution regression");
  assert.ok(route.includes("const match = /^Bearer\\s+(.+)$/i.exec(authorization)"), "Bearer token parsing regression");
  assert.equal(route.includes("export const runtime"), false, "Route runtime segment config is incompatible with Cache Components");
  assert.equal(route.includes("export const dynamic"), false, "Route dynamic segment config is incompatible with Cache Components");
  process.stdout.write("Grisan question snapshot contract: 26 assertions passed.\n");
}

main().catch((error) => {
  process.stderr.write(String(error?.stack || error) + "\n");
  process.exitCode = 1;
});
