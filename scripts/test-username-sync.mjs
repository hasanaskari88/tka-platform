import assert from 'node:assert/strict'
import test from 'node:test'
import { syncUsernameAndEmail } from '../lib/server/username-sync.ts'

const targetEmail = 'siswa2027@grisan.com'

test('updates Auth email before the profile username', async () => {
  const calls = []
  const result = await syncUsernameAndEmail({
    currentEmail: 'siswa lama@grisan.com',
    targetEmail,
    updateAuthEmail: async (email) => {
      calls.push(['auth', email])
      return { error: null }
    },
    updateProfileUsername: async () => {
      calls.push(['profile'])
      return { error: null, updated: true }
    },
  })

  assert.deepEqual(result, { stage: 'complete' })
  assert.deepEqual(calls, [['auth', targetEmail], ['profile']])
})

test('Auth rejection never changes the profile username', async () => {
  let profileWrites = 0
  const result = await syncUsernameAndEmail({
    currentEmail: 'old@grisan.com',
    targetEmail,
    updateAuthEmail: async () => ({ error: new Error('email already exists') }),
    updateProfileUsername: async () => {
      profileWrites += 1
      return { error: null, updated: true }
    },
  })

  assert.equal(result.stage, 'auth_failed')
  assert.equal(profileWrites, 0)
})

test('Auth transport failure never changes the profile username', async () => {
  const result = await syncUsernameAndEmail({
    currentEmail: 'old@grisan.com',
    targetEmail,
    updateAuthEmail: async () => { throw new Error('network unavailable') },
    updateProfileUsername: async () => ({ error: null, updated: true }),
  })

  assert.equal(result.stage, 'auth_failed')
})

test('profile failure is reported as partial after Auth email succeeds', async () => {
  const calls = []
  const result = await syncUsernameAndEmail({
    currentEmail: 'old@grisan.com',
    targetEmail,
    updateAuthEmail: async () => {
      calls.push('auth')
      return { error: null }
    },
    updateProfileUsername: async () => {
      calls.push('profile')
      return { error: new Error('database unavailable'), updated: false }
    },
  })

  assert.equal(result.stage, 'profile_partial')
  assert.deepEqual(calls, ['auth', 'profile'])
})

test('retry after Auth already changed skips duplicate Auth update and repairs profile', async () => {
  let authCalls = 0
  let profileCalls = 0
  const result = await syncUsernameAndEmail({
    currentEmail: targetEmail,
    targetEmail,
    updateAuthEmail: async () => {
      authCalls += 1
      return { error: null }
    },
    updateProfileUsername: async () => {
      profileCalls += 1
      return { error: null, updated: true }
    },
  })

  assert.deepEqual(result, { stage: 'complete' })
  assert.equal(authCalls, 0)
  assert.equal(profileCalls, 1)
})

test('missing profile row is reported as partial', async () => {
  const result = await syncUsernameAndEmail({
    currentEmail: targetEmail,
    targetEmail,
    updateAuthEmail: async () => ({ error: null }),
    updateProfileUsername: async () => ({ error: null, updated: false }),
  })

  assert.equal(result.stage, 'profile_partial')
})
