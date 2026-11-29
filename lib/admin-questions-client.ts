export type AdminQuestionMutation =
  | { action: 'insert'; examId: string; questions: Record<string, unknown>[] }
  | { action: 'update'; examId?: string; questionId: string; patch: Record<string, unknown> }
  | { action: 'delete'; examId?: string; questionIds: string[] }
  | { action: 'delete'; examId: string; deleteExam: true }

export async function mutateAdminQuestions(input: AdminQuestionMutation) {
  const response = await fetch('/api/admin/questions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    cache: 'no-store',
    body: JSON.stringify(input),
  })
  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(payload?.error || 'Perubahan soal gagal disimpan.')
  }
  return payload
}
