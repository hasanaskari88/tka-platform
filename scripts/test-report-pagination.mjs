import assert from 'node:assert/strict'
import test from 'node:test'
import { fetchAllPages } from '../lib/reports/fetch-all-pages.ts'

test('collects every page and stops after the final partial page', async () => {
  const calls = []
  const pages = [
    Array.from({ length: 3 }, (_, index) => index),
    [3, 4],
  ]

  const result = await fetchAllPages(async (from, to) => {
    calls.push([from, to])
    return { data: pages[from / 3] || [], error: null }
  }, 3)

  assert.deepEqual(result, { data: [0, 1, 2, 3, 4], error: null })
  assert.deepEqual(calls, [[0, 2], [3, 5]])
})

test('performs a final empty request when row count is an exact page multiple', async () => {
  const calls = []
  const result = await fetchAllPages(async (from, to) => {
    calls.push([from, to])
    return { data: from === 0 ? [1, 2] : from === 2 ? [3, 4] : [], error: null }
  }, 2)

  assert.deepEqual(result, { data: [1, 2, 3, 4], error: null })
  assert.deepEqual(calls, [[0, 1], [2, 3], [4, 5]])
})

test('preserves earlier rows and reports a later page error', async () => {
  const failure = new Error('page unavailable')
  const result = await fetchAllPages(async (from) => {
    if (from === 0) return { data: [1, 2], error: null }
    return { data: null, error: failure }
  }, 2)

  assert.deepEqual(result.data, [1, 2])
  assert.equal(result.error, failure)
})

test('preserves earlier rows when a later page throws', async () => {
  const failure = new Error('network interrupted')
  const result = await fetchAllPages(async (from) => {
    if (from === 0) return { data: [1], error: null }
    throw failure
  }, 1)

  assert.deepEqual(result.data, [1])
  assert.equal(result.error, failure)
})

test('treats null page data as an empty final page', async () => {
  const result = await fetchAllPages(async () => ({ data: null, error: null }))
  assert.deepEqual(result, { data: [], error: null })
})

test('rejects invalid page sizes', async () => {
  await assert.rejects(
    () => fetchAllPages(async () => ({ data: [], error: null }), 0),
    RangeError
  )
  await assert.rejects(
    () => fetchAllPages(async () => ({ data: [], error: null }), 1.5),
    RangeError
  )
})
