/**
 * Compares two row creation times (ISO 8601) so the oldest row comes first.
 * A missing or unreadable time counts as oldest. The dev shell gives sample
 * rows no creation time, and new rows must still go after them. Equal times
 * return 0, so a stable sort keeps the host order for them.
 */
export function compareCreatedTime(a: string | null, b: string | null): number {
  const timeA = a === null ? Number.NaN : Date.parse(a)
  const timeB = b === null ? Number.NaN : Date.parse(b)
  if (Number.isNaN(timeA)) return Number.isNaN(timeB) ? 0 : -1
  if (Number.isNaN(timeB)) return 1
  return timeA - timeB
}
