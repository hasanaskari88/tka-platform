export type AuthRollbackResult =
  | { rolledBack: true }
  | { rolledBack: false; error?: unknown }

/** Reports whether a newly created Auth user was actually removed after profile failure. */
export async function rollbackAuthUser(
  deleteUser: () => Promise<{ error?: unknown }>
): Promise<AuthRollbackResult> {
  try {
    const result = await deleteUser()
    if (result.error) return { rolledBack: false, error: result.error }
    return { rolledBack: true }
  } catch (error) {
    return { rolledBack: false, error }
  }
}
