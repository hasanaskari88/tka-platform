const assert = require("node:assert/strict");

async function main() {
  const { validateGrisanQuestionSnapshot } = await import("../lib/integrations/grisan-question-snapshot.mjs");
  const question = (id = "q-1") => ({ id, question_type: "multiple_choice", options: ["A", "B"], correct_option: "A" });
  const valid = { version: 1, packages: [{ id: "p-1", title: "Paket terbit", target_mode: "BOTH", show_results: true, questions: [question()] }] };

  assert.equal(validateGrisanQuestionSnapshot(valid).ok, true);
  assert.equal(validateGrisanQuestionSnapshot(null).reason, "invalid-root");
  assert.equal(validateGrisanQuestionSnapshot({ version: 2, packages: [] }).reason, "unsupported-contract");
  assert.equal(validateGrisanQuestionSnapshot({ version: 1, packages: [] }).reason, "package-count");
  assert.equal(validateGrisanQuestionSnapshot({ version: 1, packages: [{ ...valid.packages[0], questions: [] }] }).reason, "invalid-package");
  assert.equal(validateGrisanQuestionSnapshot({ version: 1, packages: [valid.packages[0], valid.packages[0]] }).reason, "duplicate-package");
  assert.equal(validateGrisanQuestionSnapshot({ version: 1, packages: [{ ...valid.packages[0], questions: [question(), question()] }] }).reason, "duplicate-question");
  assert.equal(validateGrisanQuestionSnapshot({ version: 1, packages: [{ ...valid.packages[0], questions: [{ id: "q-1" }] }] }).reason, "invalid-question");
  assert.equal(validateGrisanQuestionSnapshot({ version: 1, packages: Array.from({ length: 101 }, (_, i) => ({ id: "p-" + i, title: "P", questions: [question("q-" + i)] })) }).reason, "package-count");
  assert.equal(validateGrisanQuestionSnapshot({ version: 1, packages: [{ id: "p-1", title: "P", questions: Array.from({ length: 5001 }, (_, i) => question("q-" + i)) }] }).reason, "question-count");
  const oversized = { version: 1, packages: [{ id: "p-1", title: "P", questions: [{ ...question(), text: "x".repeat(8 * 1024 * 1024) }] }] };
  assert.equal(validateGrisanQuestionSnapshot(oversized).reason, "payload-size");
  process.stdout.write("Grisan question snapshot contract: 10 assertions passed.\n");
}

main().catch((error) => {
  process.stderr.write(String(error?.stack || error) + "\n");
  process.exitCode = 1;
});
