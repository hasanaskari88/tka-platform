export type PasswordSyncStage = 'auth_failed' | 'profile_partial' | 'complete'

type PasswordSyncResult =
  | { stage: 'auth_failed'; error?: unknown }
  | { stage: 'profile_partial'; error?: unknown }
  | { stage: 'complete' }

type PasswordSyncDependencies = {
  password: string
  updateAuthPassword: (password: string) => Promise<{ error?: unknown }>
  updateProfilePassword: (password: string) => Promise<{ error?: unknown; updated: boolean }>
}

/**
 * Keeps Auth first and the student-card credential second.
 * The two services are not transactional, so a profile failure is reported
 * explicitly as a partial result and can be safely retried with the same password.
 */
export async function syncPasswordAndCredential({
  password,
  updateAuthPassword,
  updateProfilePassword,
}: PasswordSyncDependencies): Promise<PasswordSyncResult> {
  try {
    const authResult = await updateAuthPassword(password)
    if (authResult.error) {
      return { stage: 'auth_failed', error: authResult.error }
    }
  } catch (error) {
    return { stage: 'auth_failed', error }
  }

  try {
    const profileResult = await updateProfilePassword(password)
    if (profileResult.error || !profileResult.updated) {
      return { stage: 'profile_partial', error: profileResult.error }
    }
  } catch (error) {
    return { stage: 'profile_partial', error }
  }

  return { stage: 'complete' }
}
