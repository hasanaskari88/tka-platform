import assert from 'node:assert/strict'
import test from 'node:test'
import { requirePublicationInsert, requirePublicationMutation, requirePublicationBulkMutation } from '../lib/publications/mutation-result.ts'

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

test('publication insert succeeds only when every intended recipient is returned', () => {
  assert.equal(requirePublicationInsert([{ id: 'a' }, { id: 'b' }], 2).length, 2)
})

test('publication insert rejects empty, partial, or invalid result counts', () => {
  assert.throws(() => requirePublicationInsert(null, 2), /0 dari 2/)
  assert.throws(() => requirePublicationInsert([{ id: 'a' }], 2), /1 dari 2/)
  assert.throws(() => requirePublicationInsert([], 0), /0 dari 0/)
})

import { getSafePublicationPage } from '../lib/publications/pagination.ts'

test('document pagination moves back to the last existing page after rows are removed', () => {
  assert.equal(getSafePublicationPage(4, 30, 10), 3)
  assert.equal(getSafePublicationPage(3, 20, 10), 2)
})

test('document pagination keeps valid pages and returns page one for an empty list', () => {
  assert.equal(getSafePublicationPage(2, 25, 10), 2)
  assert.equal(getSafePublicationPage(3, 0, 10), 1)
  assert.equal(getSafePublicationPage(0, 10, 10), 1)
})

test('student history pagination recovers when active documents are withdrawn', () => {\n  assert.equal(getSafePublicationPage(2, 9, 10), 1)\n  assert.equal(getSafePublicationPage(2, 10, 10), 1)\n})\n