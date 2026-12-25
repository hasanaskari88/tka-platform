export type GrisanQuestionSnapshotValidation =
  | { ok: true; packageCount: number; questionCount: number; bytes: number }
  | { ok: false; reason: string };
export declare function validateGrisanQuestionSnapshot(snapshot: unknown): GrisanQuestionSnapshotValidation;
