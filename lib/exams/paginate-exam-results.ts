export type ExamSessionCursor = {
  created_at: string
  id: string
}

/** Builds the PostgREST disjunction for the next descending keyset page. */
export function buildExamSessionCursorFilter(
  cursor: ExamSessionCursor | null
): string | null {
  if (!cursor) return null
  return `created_at.lt.${cursor.created_at},and(created_at.eq.${cursor.created_at},id.lt.${cursor.id})`
}

export type QueryPage<T> = {
  data: T[] | null
  error: unknown | null
}

/**
 * Keyset pagination for a descending (created_at, id) order.
 * New sessions inserted before the current cursor cannot shift later pages,
 * unlike offset pagination.
 */
export async function fetchAllByExamSessionCursor<
  T extends { created_at: string | null; id: string }
>(
  fetchPage: (
    cursor: ExamSessionCursor | null,
    pageSize: number
  ) => PromiseLike<QueryPage<T>>,
  pageSize = 500
): Promise<T[]> {
  if (!Number.isInteger(pageSize) || pageSize < 1) {
    throw new RangeError('pageSize must be a positive integer')
  }

  const rows: T[] = []
  const seenIds = new Set<string>()
  let cursor: ExamSessionCursor | null = null

  for (;;) {
    const result = await fetchPage(cursor, pageSize)
    if (result.error) throw result.error

    const page = result.data || []
    if (page.length > pageSize) {
      throw new Error('Exam session page exceeded the requested page size')
    }
    if (page.length === 0) return rows

    for (const row of page) {
      if (!row.id || !row.created_at) {
        throw new Error('Exam session is missing its pagination cursor')
      }
      if (!seenIds.has(row.id)) {
        seenIds.add(row.id)
        rows.push(row)
      }
    }

    if (page.length < pageSize) return rows

    const last = page[page.length - 1]
    const nextCursor = { created_at: last.created_at as string, id: last.id }
    if (
      cursor &&
      cursor.created_at === nextCursor.created_at &&
      cursor.id === nextCursor.id
    ) {
      throw new Error('Exam session pagination did not advance')
    }
    cursor = nextCursor
  }
}

/** Fetches profile rows in bounded ID groups to avoid oversized IN filters. */
export async function fetchRowsInChunks<T>(
  ids: string[],
  fetchChunk: (chunk: string[]) => PromiseLike<QueryPage<T>>,
  chunkSize = 200
): Promise<T[]> {
  if (!Number.isInteger(chunkSize) || chunkSize < 1) {
    throw new RangeError('chunkSize must be a positive integer')
  }

  const uniqueIds = [...new Set(ids.filter(Boolean))]
  const rows: T[] = []

  for (let offset = 0; offset < uniqueIds.length; offset += chunkSize) {
    const result = await fetchChunk(uniqueIds.slice(offset, offset + chunkSize))
    if (result.error) throw result.error
    rows.push(...(result.data || []))
  }

  return rows
}


export type AnswerImageCursor = {
  created_at: string
  id: string
}

/** Builds the PostgREST disjunction for the next ascending answer-image page. */
export function buildAnswerImageCursorFilter(
  cursor: AnswerImageCursor | null
): string | null {
  if (!cursor) return null
  return `created_at.gt.${cursor.created_at},and(created_at.eq.${cursor.created_at},id.gt.${cursor.id})`
}

/**
 * Stable keyset pagination for answer images. This prevents PostgREST's row
 * cap from silently truncating a large session or an export batch.
 */
export async function fetchAllAnswerImagesByCursor<
  T extends { created_at: string | null; id: string }
>(
  fetchPage: (
    cursor: AnswerImageCursor | null,
    pageSize: number
  ) => PromiseLike<QueryPage<T>>,
  pageSize = 500
): Promise<T[]> {
  if (!Number.isInteger(pageSize) || pageSize < 1) {
    throw new RangeError('pageSize must be a positive integer')
  }

  const rows: T[] = []
  const seenIds = new Set<string>()
  let cursor: AnswerImageCursor | null = null

  for (;;) {
    const result = await fetchPage(cursor, pageSize)
    if (result.error) throw result.error

    const page = result.data || []
    if (page.length > pageSize) {
      throw new Error('Answer image page exceeded the requested page size')
    }
    if (page.length === 0) return rows

    for (const row of page) {
      if (!row.id || !row.created_at) {
        throw new Error('Answer image is missing its pagination cursor')
      }
      if (!seenIds.has(row.id)) {
        seenIds.add(row.id)
        rows.push(row)
      }
    }

    if (page.length < pageSize) return rows

    const last = page[page.length - 1]
    const nextCursor = { created_at: last.created_at as string, id: last.id }
    if (
      cursor &&
      cursor.created_at === nextCursor.created_at &&
      cursor.id === nextCursor.id
    ) {
      throw new Error('Answer image pagination did not advance')
    }
    cursor = nextCursor
  }
}


/** Validates and preserves row-to-URL alignment for a signed URL batch. */
export function pairAnswerImageSignedUrls<T extends { storage_path: string }>(
  rows: T[],
  signedRows: Array<{ signedUrl?: string | null }> | null
): Array<{ row: T; signedUrl: string }> {
  if (!signedRows || signedRows.length !== rows.length) {
    throw new Error('Signed URL response count does not match the answer image batch')
  }

  return rows.map((row, index) => {
    const signedUrl = signedRows[index]?.signedUrl
    if (!signedUrl) {
      throw new Error(`Signed URL missing for answer image: ${row.storage_path}`)
    }
    return { row, signedUrl }
  })
}
