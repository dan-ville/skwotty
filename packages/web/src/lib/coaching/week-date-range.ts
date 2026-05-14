export function weekDateRange(
  startDate: string | null,
  weekNumber: number,
): (Date | null)[] {
  if (!startDate) return Array.from({ length: 7 }, () => null)

  const parsed = new Date(`${startDate}T00:00:00Z`)
  if (Number.isNaN(parsed.getTime())) return Array.from({ length: 7 }, () => null)

  // Anchor to the Sunday on or before startDate (UTC)
  const dayOfWeek = parsed.getUTCDay() // 0 = Sun
  const sundayOfWeek1 = new Date(parsed)
  sundayOfWeek1.setUTCDate(parsed.getUTCDate() - dayOfWeek)

  const weekStart = new Date(sundayOfWeek1)
  weekStart.setUTCDate(sundayOfWeek1.getUTCDate() + (weekNumber - 1) * 7)

  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart)
    d.setUTCDate(weekStart.getUTCDate() + i)
    return d
  })
}
