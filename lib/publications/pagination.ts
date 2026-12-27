/** Keep a paginated document list on a page that still exists after mutations. */
export function getSafePublicationPage(page: number, totalCount: number, pageSize: number): number {
  const validPage = Number.isInteger(page) && page > 0 ? page : 1
  const validTotal = Number.isFinite(totalCount) && totalCount > 0 ? Math.floor(totalCount) : 0
  const validPageSize = Number.isInteger(pageSize) && pageSize > 0 ? pageSize : 10
  const lastPage = Math.max(1, Math.ceil(validTotal / validPageSize))
  return Math.min(validPage, lastPage)
}
