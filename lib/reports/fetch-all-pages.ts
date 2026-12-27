export type PageResult<T> = {
  data: T[] | null
  error: unknown | null
}

export type PagedRows<T> = {
  data: T[]
  error: unknown | null
}

/**
 * Reads a Supabase/PostgREST result in bounded offset pages.
 * Keeps rows already received when a later page fails so callers can preserve
 * the existing partial-data warning behavior instead of discarding good rows.
 */
export async function fetchAllPages<T>(
  fetchPage: (from: number, to: number) => PromiseLike<PageResult<T>>,
  pageSize = 1000
): Promise<PagedRows<T>> {
  if (!Number.isInteger(pageSize) || pageSize < 1) {
    throw new RangeError('pageSize must be a positive integer')
  }

  const rows: T[] = []

  for (let from = 0; ; from += pageSize) {
    let result: PageResult<T>

    try {
      result = await fetchPage(from, from + pageSize - 1)
    } catch (error) {
      return { data: rows, error }
    }

    if (result.error) {
      return { data: rows, error: result.error }
    }

    const page = result.data || []
    rows.push(...page)

    if (page.length < pageSize) {
      return { data: rows, error: null }
    }
  }
}
