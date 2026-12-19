/* plan_days (Skwotty): change what is planned on particular dates without touching the weekly
   plan, the way tapping a day on Home does in the app (sheets.jsx DayOverride). Moving a session
   from Tuesday to Wednesday is two days in one call: Tuesday to rest, Wednesday to the routine,
   saved together.

   A date holds one override (`S.dayPlan[iso]`: a routine id, 'rest', or absent; history.js
   effectiveRoutineIds), so a routine picked for a date replaces everything that date had,
   a combined day included. The answer says so per date (`replaced`) so the assistant can tell
   the user before saving. Saved through writePlan, like the routine tools. */
import { z } from 'zod'
import { writePlan } from './routine-tools.js'
import { effectiveRoutineIds } from '../../frontend/src/lib/history.js'

const ISO = /^\d{4}-\d{2}-\d{2}$/
const MAX_DAYS = 14
// A date this far from today is almost certainly a typo (a wrong year), not a plan.
const MAX_REACH_DAYS = 366

const localIso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
const validDate = iso => {
  if (!ISO.test(iso)) return false
  const d = new Date(iso + 'T12:00:00')
  return !Number.isNaN(d.getTime()) && localIso(d) === iso
}
const daysFromToday = (iso, today) => Math.round((new Date(iso + 'T12:00:00') - new Date(today + 'T12:00:00')) / 86400000)

/**
 * Applies `days` ([{ date, plan }]) to `S` (mutated). `plan` is a routine id, 'rest', or
 * 'weekly' (drop the override). → { problems } | { changed: [{ date, before, after }] }
 */
export function planDays(S, days, today = localIso(new Date())) {
  const problems = []
  const routines = S.routines || []
  const seen = new Set()
  days.forEach((d, i) => {
    const field = `days[${i}]`
    if (!validDate(d.date)) problems.push({ field: `${field}.date`, problem: `not a date (YYYY-MM-DD): ${d.date}` })
    else if (Math.abs(daysFromToday(d.date, today)) > MAX_REACH_DAYS) problems.push({ field: `${field}.date`, problem: `${d.date} is more than a year from today (${today}); check the year` })
    else if (seen.has(d.date)) problems.push({ field: `${field}.date`, problem: `${d.date} is given twice` })
    seen.add(d.date)
    if (d.plan !== 'rest' && d.plan !== 'weekly' && !routines.some(r => r.id === d.plan)) {
      problems.push({ field: `${field}.plan`, problem: `no routine with id ${d.plan}: give a routine_id from list_routines, "rest" or "weekly"` })
    }
  })
  if (problems.length) return { problems }
  const before = Object.fromEntries(days.map(d => [d.date, effectiveRoutineIds({ ...S, dayPlan: S.dayPlan || {}, week: S.week || {} }, d.date, today)]))
  S.dayPlan = { ...(S.dayPlan || {}) }
  for (const d of days) {
    if (d.plan === 'weekly') delete S.dayPlan[d.date]
    else S.dayPlan[d.date] = d.plan
  }
  return { changed: days.map(d => ({ date: d.date, before: before[d.date] })), what: `dates ${days.map(d => d.date).join(', ')} planned` }
}

/** Each changed date as the user would read it: what it was, what it is now, the weekly plan's. */
function daysView(S, out, today = localIso(new Date())) {
  const nameOf = id => (S.routines || []).find(r => r.id === id)?.name || id
  const st = { ...S, week: S.week || {}, dayPlan: S.dayPlan || {} }
  return {
    days: out.changed.map(({ date, before }) => {
      const after = effectiveRoutineIds(st, date, today)
      const { [date]: _own, ...others } = st.dayPlan
      const weekly = effectiveRoutineIds({ ...st, dayPlan: others }, date, today)
      const dropped = before.filter(id => !after.includes(id))
      return {
        date,
        weekday: new Date(date + 'T12:00:00').toLocaleDateString('en', { weekday: 'long' }),
        before: before.map(nameOf),
        after: after.map(nameOf),
        weekly_plan: weekly.map(nameOf),
        overridden: st.dayPlan[date] != null,
        ...(dropped.length && after.length ? { replaced: dropped.map(nameOf) } : {}),
      }
    }),
  }
}

export const planDaysTool = {
  name: 'plan_days',
  description: [
    'Change what is planned on particular dates, without touching the weekly plan (get_week_plan `weekdays`): move a session to another day, rest on a day, or put a date back on the weekly plan.',
    'Each entry of `days` is a date (YYYY-MM-DD, the user\'s local date) and `plan`: a routine_id from list_routines, "rest", or "weekly" to drop that date\'s change.',
    'To move Tuesday\'s session to Wednesday, pass both days in one call: Tuesday "rest" and Wednesday the routine. They are saved together.',
    'A date holds ONE routine: picking one replaces everything that date had, a combined day too (the answer lists it under `replaced`). If the user wants two routines that day, tell them the second one is started by hand.',
    'Call with dry_run: true first, show the user the before and after per date, and save once they agree. Pass expected_revision (list_routines) to save only over what they saw.',
  ].join(' '),
  schema: {
    days: z.array(z.object({
      date: z.string().describe('The date, YYYY-MM-DD, in the user\'s time zone.'),
      plan: z.string().min(1).max(60).describe('A routine_id from list_routines, "rest", or "weekly" (back to the weekly plan).'),
    })).min(1).max(MAX_DAYS),
    expected_revision: z.number().int().min(0).optional(),
    dry_run: z.boolean().optional(),
  },
  handler: async (p, { env = process.env, fetchImpl, today } = {}) => writePlan({
    env, fetchImpl, dryRun: p.dry_run === true, exact: p.expected_revision ?? null,
    change: S => planDays(S, p.days, today),
    view: (S, out) => daysView(S, out, today),
  }),
}

export const DAY_TOOLS = [planDaysTool]
