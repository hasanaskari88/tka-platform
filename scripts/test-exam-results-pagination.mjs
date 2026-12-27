import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildAnswerImageCursorFilter,
  buildExamSessionCursorFilter,
  fetchAllAnswerImagesByCursor,
  fetchAllByExamSessionCursor,
  fetchRowsInChunks,
  pairAnswerImageSignedUrls,
} from '../lib/exams/paginate-exam-results.ts'

const row = (id, created_at = `2026-12-26T10:00:${id.padStart(2, '0')}.000Z`) => ({
  id,
  created_at,
})

test('keyset pagination collects every page in descending cursor order', async () => {
  const pages = [[row('09'), row('08')], [row('07'), row('06')], [row('05')]]
  const cursors = []
  const result = await fetchAllByExamSessionCursor(async (cursor, limit) => {
    cursors.push({ cursor, limit })
    return { data: pages[cursors.length - 1] || [], error: null }
  }, 2)

  assert.deepEqual(result.map((item) => item.id), ['09', '08', '07', '06', '05'])
  assert.deepEqual(cursors, [
    { cursor: null, limit: 2 },
    { cursor: { created_at: row('08').created_at, id: '08' }, limit: 2 },
    { cursor: { created_at: row('06').created_at, id: '06' }, limit: 2 },
  ])
})

test('uses ID as a deterministic tie-break when timestamps are identical', async () => {
  const sameTime = '2026-12-26T10:00:00.000Z'
  const pages = [
    [row('c', sameTime), row('b', sameTime)],
    [row('a', sameTime)],
  ]
  const cursors = []
  const result = await fetchAllByExamSessionCursor(async (cursor) => {
    cursors.push(cursor)
    return { data: pages[cursors.length - 1] || [], error: null }
  }, 2)

  assert.deepEqual(result.map((item) => item.id), ['c', 'b', 'a'])
  assert.deepEqual(cursors[1], { created_at: sameTime, id: 'b' })
})

test('requests an empty final page when result count is an exact page multiple', async () => {
  const calls = []
  const result = await fetchAllByExamSessionCursor(async (cursor) => {
    calls.push(cursor)
    if (calls.length === 1) return { data: [row('04'), row('03')], error: null }
    if (calls.length === 2) return { data: [row('02'), row('01')], error: null }
    return { data: [], error: null }
  }, 2)

  assert.deepEqual(result.map((item) => item.id), ['04', '03', '02', '01'])
  assert.equal(calls.length, 3)
})

test('new rows before the cursor do not shift or duplicate later pages', async () => {
  const all = [row('09'), row('08'), row('07'), row('06'), row('05')]
  let calls = 0
  const result = await fetchAllByExamSessionCursor(async (cursor, limit) => {
    calls += 1
    if (calls === 2) all.unshift(row('10'))
    const remaining = cursor
      ? all.filter((item) =>
          item.created_at < cursor.created_at ||
          (item.created_at === cursor.created_at && item.id < cursor.id)
        )
      : all
    return { data: remaining.slice(0, limit), error: null }
  }, 2)

  assert.deepEqual(result.map((item) => item.id), ['09', '08', '07', '06', '05'])
  assert.equal(new Set(result.map((item) => item.id)).size, result.length)
})

test('fails closed on query errors instead of calculating partial exam results', async () => {
  const failure = new Error('permission denied')
  await assert.rejects(
    () => fetchAllByExamSessionCursor(async () => ({ data: null, error: failure })),
    (error) => error === failure
  )
})

test('rejects rows without a usable cursor', async () => {
  await assert.rejects(
    () => fetchAllByExamSessionCursor(async () => ({
      data: [{ id: 'x', created_at: null }],
      error: null,
    })),
    /missing its pagination cursor/
  )
})

test('rejects invalid pagination sizes', async () => {
  await assert.rejects(
    () => fetchAllByExamSessionCursor(async () => ({ data: [], error: null }), 0),
    RangeError
  )
})

test('profile IDs are deduplicated and fetched in bounded chunks', async () => {
  const received = []
  const ids = Array.from({ length: 405 }, (_, index) => `u${index}`)
  ids.splice(10, 0, 'u0')
  const result = await fetchRowsInChunks(ids, async (chunk) => {
    received.push(chunk)
    return { data: chunk.map((id) => ({ id })), error: null }
  }, 200)

  assert.deepEqual(received.map((chunk) => chunk.length), [200, 200, 5])
  assert.equal(result.length, 405)
  assert.equal(new Set(result.map((item) => item.id)).size, 405)
})

test('profile chunk errors reject without silently returning partial identities', async () => {
  const failure = new Error('profile query failed')
  let calls = 0
  await assert.rejects(
    () => fetchRowsInChunks(['a', 'b', 'c'], async () => {
      calls += 1
      if (calls === 1) return { data: [{ id: 'a' }], error: null }
      return { data: null, error: failure }
    }, 2),
    (error) => error === failure
  )
})

test('empty profile input does not issue a query', async () => {
  let called = false
  const result = await fetchRowsInChunks([], async () => {
    called = true
    return { data: [], error: null }
  })
  assert.deepEqual(result, [])
  assert.equal(called, false)
})

test('builds the exact PostgREST keyset disjunction and omits it on the first page', () => {
  const cursor = {
    created_at: '2026-12-26T10:00:00.123+00:00',
    id: '123e4567-e89b-12d3-a456-426614174000',
  }
  assert.equal(buildExamSessionCursorFilter(null), null)
  assert.equal(
    buildExamSessionCursorFilter(cursor),
    'created_at.lt.2026-12-26T10:00:00.123+00:00,and(created_at.eq.2026-12-26T10:00:00.123+00:00,id.lt.123e4567-e89b-12d3-a456-426614174000)'
  )
})


const imageRow = (id, created_at = '2026-12-26T10:00:00.000Z') => ({
  id,
  created_at,
  session_id: 'session-1',
  question_id: 'question-1',
  storage_path: `photos/${id}.jpg`,
})

test('answer-image keyset pagination collects all rows across pages', async () => {
  const pages = [
    [imageRow('a'), imageRow('b')],
    [imageRow('c'), imageRow('d')],
    [imageRow('e')],
  ]
  const cursors = []
  const result = await fetchAllAnswerImagesByCursor(async (cursor, limit) => {
    cursors.push({ cursor, limit })
    return { data: pages[cursors.length - 1] || [], error: null }
  }, 2)

  assert.deepEqual(result.map((item) => item.id), ['a', 'b', 'c', 'd', 'e'])
  assert.deepEqual(cursors[1], {
    cursor: { created_at: imageRow('b').created_at, id: 'b' },
    limit: 2,
  })
})

test('answer-image pagination uses ID tie-break for equal timestamps', async () => {
  const timestamp = '2026-12-26T10:00:00.000Z'
  const pages = [[imageRow('a', timestamp), imageRow('b', timestamp)], [imageRow('c', timestamp)]]
  const cursors = []
  const result = await fetchAllAnswerImagesByCursor(async (cursor) => {
    cursors.push(cursor)
    return { data: pages[cursors.length - 1] || [], error: null }
  }, 2)

  assert.deepEqual(result.map((item) => item.id), ['a', 'b', 'c'])
  assert.deepEqual(cursors[1], { created_at: timestamp, id: 'b' })
})

test('answer-image pagination requests an empty final page for exact multiples', async () => {
  let calls = 0
  const result = await fetchAllAnswerImagesByCursor(async () => {
    calls += 1
    if (calls === 1) return { data: [imageRow('a'), imageRow('b')], error: null }
    if (calls === 2) return { data: [imageRow('c'), imageRow('d')], error: null }
    return { data: [], error: null }
  }, 2)

  assert.equal(result.length, 4)
  assert.equal(calls, 3)
})

test('answer-image pagination fails closed on later page errors', async () => {
  const failure = new Error('answer image query failed')
  let calls = 0
  await assert.rejects(
    () => fetchAllAnswerImagesByCursor(async () => {
      calls += 1
      return calls === 1
        ? { data: [imageRow('a'), imageRow('b')], error: null }
        : { data: null, error: failure }
    }, 2),
    (error) => error === failure
  )
})

test('answer-image pagination rejects missing cursors and invalid page sizes', async () => {
  await assert.rejects(
    () => fetchAllAnswerImagesByCursor(async () => ({
      data: [{ id: 'x', created_at: null }],
      error: null,
    })),
    /missing its pagination cursor/
  )
  await assert.rejects(
    () => fetchAllAnswerImagesByCursor(async () => ({ data: [], error: null }), 0),
    RangeError
  )
})

test('builds exact ascending PostgREST answer-image cursor filter', () => {
  const cursor = {
    created_at: '2026-12-26T10:00:00.123+00:00',
    id: '123e4567-e89b-12d3-a456-426614174000',
  }
  assert.equal(buildAnswerImageCursorFilter(null), null)
  assert.equal(
    buildAnswerImageCursorFilter(cursor),
    'created_at.gt.2026-12-26T10:00:00.123+00:00,and(created_at.eq.2026-12-26T10:00:00.123+00:00,id.gt.123e4567-e89b-12d3-a456-426614174000)'
  )
})


test('answer-image pagination safely collects more than the default 1,000-row cap', async () => {
  const allRows = Array.from({ length: 1001 }, (_, index) =>
    imageRow(String(index).padStart(4, '0'), new Date(Date.UTC(2026, 11, 26, 10, 0, index)).toISOString())
  )
  let calls = 0
  const result = await fetchAllAnswerImagesByCursor(async (cursor, pageSize) => {
    calls += 1
    const remaining = cursor
      ? allRows.filter((item) =>
          item.created_at > cursor.created_at ||
          (item.created_at === cursor.created_at && item.id > cursor.id)
        )
      : allRows
    return { data: remaining.slice(0, pageSize), error: null }
  }, 500)

  assert.equal(result.length, 1001)
  assert.equal(calls, 3)
  assert.equal(result[0].id, '0000')
  assert.equal(result.at(-1).id, '1000')
})

test('signed URL pairing preserves exact row order and identity', () => {
  const rows = [imageRow('a'), imageRow('b')]
  const pairs = pairAnswerImageSignedUrls(rows, [
    { signedUrl: 'https://storage.example/a' },
    { signedUrl: 'https://storage.example/b' },
  ])
  assert.deepEqual(pairs, [
    { row: rows[0], signedUrl: 'https://storage.example/a' },
    { row: rows[1], signedUrl: 'https://storage.example/b' },
  ])
})

test('signed URL pairing rejects incomplete or misaligned responses instead of dropping photos', () => {
  const rows = [imageRow('a'), imageRow('b')]
  assert.throws(
    () => pairAnswerImageSignedUrls(rows, [{ signedUrl: 'https://storage.example/a' }]),
    /response count does not match/
  )
  assert.throws(
    () => pairAnswerImageSignedUrls(rows, [
      { signedUrl: 'https://storage.example/a' },
      { signedUrl: null },
    ]),
    /Signed URL missing for answer image/
  )
})


test('exam-session pagination rejects a repeated full page that cannot advance the cursor', async () => {
  const repeated = [row('09'), row('08')]
  let calls = 0
  await assert.rejects(
    () => fetchAllByExamSessionCursor(async () => {
      calls += 1
      return { data: repeated, error: null }
    }, 2),
    /pagination did not advance/
  )
  assert.equal(calls, 2)
})

test('exam-session pagination rejects a response larger than the requested page size', async () => {
  await assert.rejects(
    () => fetchAllByExamSessionCursor(async () => ({
      data: [row('09'), row('08'), row('07')],
      error: null,
    }), 2),
    /page exceeded the requested page size/
  )
})

test('answer-image pagination rejects a repeated full page that cannot advance the cursor', async () => {
  const repeated = [imageRow('a'), imageRow('b')]
  let calls = 0
  await assert.rejects(
    () => fetchAllAnswerImagesByCursor(async () => {
      calls += 1
      return { data: repeated, error: null }
    }, 2),
    /pagination did not advance/
  )
  assert.equal(calls, 2)
})

test('answer-image pagination rejects a response larger than the requested page size', async () => {
  await assert.rejects(
    () => fetchAllAnswerImagesByCursor(async () => ({
      data: [imageRow('a'), imageRow('b'), imageRow('c')],
      error: null,
    }), 2),
    /page exceeded the requested page size/
  )
})
