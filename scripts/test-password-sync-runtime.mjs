import assert from 'node:assert/strict'
import test from 'node:test'
import { syncPasswordAndCredential } from '../lib/server/password-sync.ts'

const password = 'kelas2027'
const success = { error: null, updated: true }

test('Auth and student-card credential are updated in order', async () => {
  const calls = []
  const result = await syncPasswordAndCredential({
    password,
    updateAuthPassword: async (value) => {
      calls.push(['auth', value])
      return { error: null }
    },
    updateProfilePassword: async (value) => {
      calls.push(['profile', value])
      return success
    },
  })

  assert.deepEqual(result, { stage: 'complete' })
  assert.deepEqual(calls, [['auth', password], ['profile', password]])
})

test('Auth rejection never writes the student-card credential', async () => {
  let profileWrites = 0
  const result = await syncPasswordAndCredential({
    password,
    updateAuthPassword: async () => ({ error: new Error('Auth rejected') }),
    updateProfilePassword: async () => {
      profileWrites += 1
      return success
    },
  })

  assert.equal(result.stage, 'auth_failed')
  assert.equal(profileWrites, 0)
})

test('Auth transport exception never writes the student-card credential', async () => {
  let profileWrites = 0
  const result = await syncPasswordAndCredential({
    password,
    updateAuthPassword: async () => {
      throw new Error('Auth network failure')
    },
    updateProfilePassword: async () => {
      profileWrites += 1
      return success
    },
  })

  assert.equal(result.stage, 'auth_failed')
  assert.equal(profileWrites, 0)
})

test('profile database error is reported as partial after Auth succeeds', async () => {
  const calls = []
  const result = await syncPasswordAndCredential({
    password,
    updateAuthPassword: async () => {
      calls.push('auth')
      return { error: null }
    },
    updateProfilePassword: async () => {
      calls.push('profile')
      return { error: new Error('DB unavailable'), updated: false }
    },
  })

  assert.equal(result.stage, 'profile_partial')
  assert.deepEqual(calls, ['auth', 'profile'])
})

test('missing profile row is reported as partial after Auth succeeds', async () => {
  const result = await syncPasswordAndCredential({
    password,
    updateAuthPassword: async () => ({ error: null }),
    updateProfilePassword: async () => ({ error: null, updated: false }),
  })

  assert.equal(result.stage, 'profile_partial')
})

test('profile transport exception is reported as partial after Auth succeeds', async () => {
  const result = await syncPasswordAndCredential({
    password,
    updateAuthPassword: async () => ({ error: null }),
    updateProfilePassword: async () => {
      throw new Error('DB network failure')
    },
  })

  assert.equal(result.stage, 'profile_partial')
})

test('retrying the same password repeats both writes in the required order', async () => {
  let profileAvailable = false
  const authPasswords = []
  const profilePasswords = []

  const run = () => syncPasswordAndCredential({
    password,
    updateAuthPassword: async (value) => {
      authPasswords.push(value)
      return { error: null }
    },
    updateProfilePassword: async (value) => {
      profilePasswords.push(value)
      return { error: null, updated: profileAvailable }
    },
  })

  assert.equal((await run()).stage, 'profile_partial')
  profileAvailable = true
  assert.equal((await run()).stage, 'complete')
  assert.deepEqual(authPasswords, [password, password])
  assert.deepEqual(profilePasswords, [password, password])
})
