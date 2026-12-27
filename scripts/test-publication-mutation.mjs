import assert from 'node:assert/strict'
import test from 'node:test'
import { requirePublicationMutation, requirePublicationBulkMutation } from '../lib/publications/mutation-result.ts'

test('single mutation succeeds only when the database returns the affected row', () => {
  assert.deepEqual(requirePublicationMutation({ id: 'doc-1' }, 'ditarik'), { id: 'doc-1' })
})

test('single mutation rejects zero affected rows', () => {
  assert.throws(() => requirePublicationMutation(null, 'ditarik'), /tidak ditemukan/)
})

test('bulk mutation succeeds only when every requested row was affected', () => {
  assert.equal(requirePublicationBulkMutation([{ id: 'a' }, { id: 'b' }], 2, 'dihapus').length, 2)
})

test('bulk mutation reports partial or zero affected rows', () => {
  assert.throws(() => requirePublicationBulkMutation([{ id: 'a' }], 2, 'dihapus'), /1 dari 2/)
  assert.throws(() => requirePublicationBulkMutation([], 1, 'ditarik'), /0 dari 1/)
})

test('bulk mutation rejects invalid expected counts', () => {
  assert.throws(() => requirePublicationBulkMutation([], 0, 'dihapus'), /0 dari 0/)
})
