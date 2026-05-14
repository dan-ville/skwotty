// KPI helpers — pure functions. The route handler is responsible for the SQL queries
// that produce the inputs; these functions shape the aggregates into the API response.

export type WeeklyCompletion = { completed: number; planned: number; ratio: number }

export function computeWeeklyCompletion(args: { planned: number; completed: number }): WeeklyCompletion {
  if (args.planned === 0) return { completed: 0, planned: 0, ratio: 0 }
  return { completed: args.completed, planned: args.planned, ratio: args.completed / args.planned }
}

export type Adherence = { current: number; prior: number; delta: number }

export function computeAdherence(args: {
  currentPlanned: number
  currentCompleted: number
  priorPlanned: number
  priorCompleted: number
}): Adherence {
  const current = args.currentPlanned === 0 ? 0 : args.currentCompleted / args.currentPlanned
  const prior = args.priorPlanned === 0 ? 0 : args.priorCompleted / args.priorPlanned
  return { current, prior, delta: current - prior }
}

export type PRsThisMonth = { count: number; exercises: string[] }

export function computePRsThisMonth(prs: { exerciseName: string; achievedAt: Date }[]): PRsThisMonth {
  const count = prs.length
  const sorted = [...prs].sort((a, b) => b.achievedAt.getTime() - a.achievedAt.getTime())
  const seen = new Set<string>()
  const exercises: string[] = []
  for (const pr of sorted) {
    if (seen.has(pr.exerciseName)) continue
    seen.add(pr.exerciseName)
    exercises.push(pr.exerciseName)
    if (exercises.length >= 3) break
  }
  return { count, exercises }
}

// Compute the UTC date a given program workout falls on.
// `startDate` is the program's start date as an ISO date string (YYYY-MM-DD).
// `weekNumber` is 1-indexed. `dayOfWeek` follows the createProgramWorkoutDto convention:
// 0 = Sunday, 1 = Monday, ..., 6 = Saturday.
//
// We anchor week 1 to the Sunday on or before `startDate`, then add `(weekNumber - 1) * 7 + dayOfWeek` days.
// This makes `dayOfWeek` a real weekday, not an offset from `startDate`.
export function programWorkoutDate(
  startDate: string,
  pw: { weekNumber: number; dayOfWeek: number },
): Date {
  const parsed = new Date(`${startDate}T00:00:00.000Z`)
  const anchorSunday = new Date(parsed)
  anchorSunday.setUTCDate(parsed.getUTCDate() - parsed.getUTCDay())
  const out = new Date(anchorSunday)
  out.setUTCDate(anchorSunday.getUTCDate() + (pw.weekNumber - 1) * 7 + pw.dayOfWeek)
  return out
}

// Compute the 1-indexed program week that `today` falls in.
// Anchored to the Sunday on or before `startDate` so it agrees with programWorkoutDate's
// dayOfWeek convention. Caller is responsible for clamping into [1, totalWeeks] if needed.
// Returns 0 when `today` is in the week immediately before the program starts; negative for earlier weeks.
export function programCurrentWeek(startDate: string, today: Date): number {
  const parsed = new Date(`${startDate}T00:00:00.000Z`)
  const anchorSunday = new Date(parsed)
  anchorSunday.setUTCDate(parsed.getUTCDate() - parsed.getUTCDay())

  const todaySunday = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()))
  todaySunday.setUTCDate(todaySunday.getUTCDate() - todaySunday.getUTCDay())

  const msPerWeek = 7 * 24 * 60 * 60 * 1000
  return Math.round((todaySunday.getTime() - anchorSunday.getTime()) / msPerWeek) + 1
}

export type AvgRpe = { current: number | null; prior: number | null; delta: number }

export function computeAvgRpe(args: { currentRpes: number[]; priorRpes: number[] }): AvgRpe {
  const avg = (xs: number[]): number | null => (xs.length === 0 ? null : xs.reduce((a, b) => a + b, 0) / xs.length)
  const current = avg(args.currentRpes)
  const prior = avg(args.priorRpes)
  const delta = current === null || prior === null ? 0 : current - prior
  return { current, prior, delta }
}
