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

export type AvgRpe = { current: number | null; prior: number | null; delta: number }

export function computeAvgRpe(args: { currentRpes: number[]; priorRpes: number[] }): AvgRpe {
  const avg = (xs: number[]): number | null => (xs.length === 0 ? null : xs.reduce((a, b) => a + b, 0) / xs.length)
  const current = avg(args.currentRpes)
  const prior = avg(args.priorRpes)
  const delta = current === null || prior === null ? 0 : current - prior
  return { current, prior, delta }
}
