export const GRISAN_SNAPSHOT_LIMITS = Object.freeze({
  packages: 100,
  questions: 5000,
  bytes: 8 * 1024 * 1024,
});

export function validateGrisanQuestionSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) {
    return { ok: false, reason: "invalid-root" };
  }
  if (snapshot.version !== 1 || !Array.isArray(snapshot.packages)) {
    return { ok: false, reason: "unsupported-contract" };
  }
  if (snapshot.packages.length < 1 || snapshot.packages.length > GRISAN_SNAPSHOT_LIMITS.packages) {
    return { ok: false, reason: "package-count" };
  }

  let questionCount = 0;
  const packageIds = new Set();
  const questionIds = new Set();
  for (const item of snapshot.packages) {
    if (!item || typeof item !== "object" || Array.isArray(item) ||
        typeof item.id !== "string" || !item.id.trim() ||
        typeof item.title !== "string" || !item.title.trim() ||
        !Array.isArray(item.questions) || item.questions.length === 0 ||
        (item.target_mode != null && typeof item.target_mode !== "string") ||
        (item.show_results != null && typeof item.show_results !== "boolean")) {
      return { ok: false, reason: "invalid-package" };
    }
    if (packageIds.has(item.id)) return { ok: false, reason: "duplicate-package" };
    packageIds.add(item.id);
    for (const question of item.questions) {
      if (!question || typeof question !== "object" || Array.isArray(question) ||
          typeof question.id !== "string" || !question.id.trim() ||
          typeof question.question_type !== "string" || !question.question_type.trim()) {
        return { ok: false, reason: "invalid-question" };
      }
      const key = item.id + ":" + question.id;
      if (questionIds.has(key)) return { ok: false, reason: "duplicate-question" };
      questionIds.add(key);
      questionCount += 1;
      if (questionCount > GRISAN_SNAPSHOT_LIMITS.questions) {
        return { ok: false, reason: "question-count" };
      }
    }
  }

  const bytes = Buffer.byteLength(JSON.stringify(snapshot), "utf8");
  if (bytes > GRISAN_SNAPSHOT_LIMITS.bytes) return { ok: false, reason: "payload-size" };
  return { ok: true, packageCount: snapshot.packages.length, questionCount, bytes };
}
