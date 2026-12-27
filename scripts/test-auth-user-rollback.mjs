import assert from 'node:assert/strict'
import test from 'node:test'
import { rollbackAuthUser } from '../lib/server/auth-user-rollback.ts'

test('reports a successful Auth rollback', async () => {
  const result = await rollbackAuthUser(async () => ({ error: null }))
  assert.deepEqual(result, { rolledBack: true })
})

test('reports an Auth rollback API error instead of claiming success', async () => {
  const failure = new Error('delete denied')
  const result = await rollbackAuthUser(async () => ({ error: failure }))
  assert.deepEqual(result, { rolledBack: false, error: failure })
})

test('reports an Auth rollback transport exception', async () => {
  const failure = new Error('network unavailable')
  const result = await rollbackAuthUser(async () => { throw failure })
  assert.deepEqual(result, { rolledBack: false, error: failure })
})
