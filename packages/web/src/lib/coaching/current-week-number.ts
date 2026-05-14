export function currentWeekNumber(
  startDate: string | null,
  totalWeeks: number,
  today: Date = new Date(),
): number {
  if (!startDate) return 1
  if (totalWeeks < 1) return 1

  const parsed = new Date(`${startDate}T00:00:00Z`)
  if (Number.isNaN(parsed.getTime())) return 1

  const sundayOfWeek1 = new Date(parsed)
  sundayOfWeek1.setUTCDate(parsed.getUTCDate() - parsed.getUTCDay())

  const msPerWeek = 7 * 24 * 60 * 60 * 1000
  const diffMs = today.getTime() - sundayOfWeek1.getTime()
  const week = Math.floor(diffMs / msPerWeek) + 1
  if (week < 1) return 1
  if (week > totalWeeks) return totalWeeks
  return week
}
