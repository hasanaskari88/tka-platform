export type UsernameSyncStage = 'auth_failed' | 'profile_partial' | 'complete'

export type UsernameSyncResult =
  | { stage: 'auth_failed'; error?: unknown }
  | { stage: 'profile_partial'; error?: unknown }
  | { stage: 'complete' }

type UsernameSyncDependencies = {
  currentEmail: string | null
  targetEmail: string
  updateAuthEmail: (email: string) => Promise<{ error?: unknown }>
  updateProfileUsername: () => Promise<{ error?: unknown; updated: boolean }>
}

/**
 * Keeps the login email used by username-based sign-in aligned with profiles.username.
 * Auth is updated first; a failed profile write is reported as partial and is retryable.
 */
export async function syncUsernameAndEmail({
  currentEmail,
  targetEmail,
  updateAuthEmail,
  updateProfileUsername,
}: UsernameSyncDependencies): Promise<UsernameSyncResult> {
  if (currentEmail !== targetEmail) {
    try {
      const authResult = await updateAuthEmail(targetEmail)
      if (authResult.error) {
        return { stage: 'auth_failed', error: authResult.error }
      }
    } catch (error) {
      return { stage: 'auth_failed', error }
    }
  }

  try {
    const profileResult = await updateProfileUsername()
    if (profileResult.error || !profileResult.updated) {
      return { stage: 'profile_partial', error: profileResult.error }
    }
  } catch (error) {
    return { stage: 'profile_partial', error }
  }

  return { stage: 'complete' }
}
