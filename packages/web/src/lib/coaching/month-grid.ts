// Pure date helpers for the Month calendar view. UTC-anchored throughout to match
// the existing program-week math (programWorkoutDate / weekDateRange).

export type MonthCell = {
  date: Date // UTC midnight
  inMonth: boolean // whether this calendar day is in the requested year/month
}

// Returns a 35- or 42-cell grid for a calendar month, padded on each side so the
// grid starts on a Sunday and ends on a Saturday.
// `month` is 1-indexed (1 = Jan, 12 = Dec).
export function monthGridDates(year: number, month: number): MonthCell[] {
  const first = new Date(Date.UTC(year, month - 1, 1))
  const startSunday = new Date(first)
  startSunday.setUTCDate(first.getUTCDate() - first.getUTCDay())

  const lastDayOfMonth = new Date(Date.UTC(year, month, 0)) // day 0 of next month = last day of this month
  const endSaturday = new Date(lastDayOfMonth)
  endSaturday.setUTCDate(lastDayOfMonth.getUTCDate() + (6 - lastDayOfMonth.getUTCDay()))

  const cells: MonthCell[] = []
  const cursor = new Date(startSunday)
  while (cursor.getTime() <= endSaturday.getTime()) {
    const inMonth = cursor.getUTCMonth() === month - 1 && cursor.getUTCFullYear() === year
    cells.push({ date: new Date(cursor), inMonth })
    cursor.setUTCDate(cursor.getUTCDate() + 1)
  }
  return cells
}

// Maps a calendar date to its (weekNumber, dayOfWeek) inside the program, or null
// if the date falls outside the program range. Week 1 is anchored to the Sunday
// on or before `startDate`; dayOfWeek is 0=Sun..6=Sat.
export function programWeekDayForDate(
  date: Date,
  startDate: string | null,
  totalWeeks: number,
): { weekNumber: number; dayOfWeek: number } | null {
  if (!startDate) return null

  const parsed = new Date(`${startDate}T00:00:00.000Z`)
  if (Number.isNaN(parsed.getTime())) return null

  const anchorSunday = new Date(parsed)
  anchorSunday.setUTCDate(parsed.getUTCDate() - parsed.getUTCDay())

  const dateMidnight = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))
  const msPerDay = 24 * 60 * 60 * 1000
  const diffDays = Math.round((dateMidnight.getTime() - anchorSunday.getTime()) / msPerDay)

  if (diffDays < 0) return null
  if (diffDays >= totalWeeks * 7) return null

  return {
    weekNumber: Math.floor(diffDays / 7) + 1,
    dayOfWeek: diffDays % 7,
  }
}
