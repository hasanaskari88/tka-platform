/** Formats a Date for an HTML date input using the device's local calendar date. */
export function formatLocalDateInputValue(date: Date): string {
  if (!Number.isFinite(date.getTime())) {
    throw new RangeError('date must be a valid Date')
  }

  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}
