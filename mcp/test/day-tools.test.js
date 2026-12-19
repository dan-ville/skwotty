import { describe, test, expect } from 'vitest'
import { planDays, planDaysTool } from '../src/day-tools.js'

// Bench on Tuesday, Back Floor every day: the owner's combined days (getDay: Tue = 2, Wed = 3).
const doc = () => ({
  unit: 'kg',
  routines: [{ id: 'bench', name: 'Bench Day', ex: [] }, { id: 'floor', name: 'Back Floor', ex: [] }],
  week: { 2: ['bench', 'floor'], 3: ['floor'] },
  dayPlan: { '2026-12-01': 'floor' },
})
const TODAY = '2026-12-19'
const TUE = '2026-12-22'
const WED = '2026-12-23'

/** A fake openGym server: GET /api/me and /api/data, PUT /api/data recorded. */
function fakeApi(state, rev = 7) {
  const puts = []
  const fetchImpl = async (url, init) => {
    const path = new URL(url).pathname
    const json = body => ({ ok: true, status: 200, json: async () => body })
    if (path === '/api/me') return json({ user: { id: 'u1' } })
    if (path === '/api/data' && init.method === 'GET') return json({ state, rev })
    if (path === '/api/data' && init.method === 'PUT') { const b = JSON.parse(init.body); puts.push(b); return json({ rev: rev + 1 }) }
    throw new Error('unexpected ' + init.method + ' ' + path)
  }
  return { fetchImpl, puts, env: { OPENGYM_URL: 'http://localhost:1', OPENGYM_TOKEN: 'abc.def' } }
}
const call = (api, p) => planDaysTool.handler(p, { env: api.env, fetchImpl: api.fetchImpl, today: TODAY })

describe('planDays', () => {
  test('moves Tuesday to Wednesday as two overrides, leaving the weekly plan and other dates alone', () => {
    const S = doc()
    const out = planDays(S, [{ date: TUE, plan: 'rest' }, { date: WED, plan: 'bench' }], TODAY)
    expect(out.problems).toBeUndefined()
    expect(S.dayPlan).toEqual({ '2026-12-01': 'floor', [TUE]: 'rest', [WED]: 'bench' })
    expect(S.week).toEqual(doc().week)
    expect(out.changed).toEqual([{ date: TUE, before: ['bench', 'floor'] }, { date: WED, before: ['floor'] }])
  })
  test('"weekly" drops a date\'s override', () => {
    const S = doc()
    planDays(S, [{ date: '2026-12-01', plan: 'weekly' }], '2026-11-30')
    expect(S.dayPlan).toEqual({})
  })
  test('refuses bad dates, unknown routines, a date twice and a wrong year, and changes nothing', () => {
    const S = doc()
    const out = planDays(S, [
      { date: '2026-02-30', plan: 'rest' },
      { date: WED, plan: 'nope' },
      { date: WED, plan: 'rest' },
      { date: '2028-12-23', plan: 'rest' },
    ], TODAY)
    expect(out.problems.map(p => p.field)).toEqual(['days[0].date', 'days[1].plan', 'days[2].date', 'days[3].date'])
    expect(S.dayPlan).toEqual(doc().dayPlan)
  })
})

describe('plan_days tool', () => {
  test('a dry run shows before and after per date, says what a combined day loses, and saves nothing', async () => {
    const api = fakeApi(doc())
    const r = await call(api, { days: [{ date: TUE, plan: 'rest' }, { date: WED, plan: 'bench' }], dry_run: true })
    expect(api.puts).toHaveLength(0)
    expect(r).toMatchObject({ saved: false, dry_run: true, revision: 7 })
    expect(r.would_save.days).toEqual([
      { date: TUE, weekday: 'Tuesday', before: ['Bench Day', 'Back Floor'], after: [], weekly_plan: ['Bench Day', 'Back Floor'], overridden: true },
      { date: WED, weekday: 'Wednesday', before: ['Back Floor'], after: ['Bench Day'], weekly_plan: ['Back Floor'], overridden: true, replaced: ['Back Floor'] },
    ])
  })
  test('saves both days in one write over the revision it read', async () => {
    const api = fakeApi(doc())
    const r = await call(api, { days: [{ date: TUE, plan: 'rest' }, { date: WED, plan: 'bench' }] })
    expect(r).toMatchObject({ saved: true, revision: 8 })
    expect(api.puts).toHaveLength(1)
    expect(api.puts[0].baseRev).toBe(7)
    expect(api.puts[0].state.dayPlan).toEqual({ '2026-12-01': 'floor', [TUE]: 'rest', [WED]: 'bench' })
    expect(api.puts[0].state.week).toEqual(doc().week)
  })
  test('expected_revision that is no longer current saves nothing', async () => {
    const api = fakeApi(doc(), 9)
    const r = await call(api, { days: [{ date: WED, plan: 'bench' }], expected_revision: 7 })
    expect(r).toMatchObject({ saved: false, conflict: true, revision: 9 })
    expect(api.puts).toHaveLength(0)
  })
  test('problems come back without a write', async () => {
    const api = fakeApi(doc())
    const r = await call(api, { days: [{ date: WED, plan: 'leg-day' }] })
    expect(r.saved).toBe(false)
    expect(r.problems[0].field).toBe('days[0].plan')
    expect(api.puts).toHaveLength(0)
  })
})

test('plan_days is listed, as a write, for tokens that may change plans only', async () => {
  const { toolAllowed, buildServer } = await import('../src/server.js')
  expect(toolAllowed('plan_days', { plans: 'apply' })).toBe(true)
  expect(toolAllowed('plan_days', { plans: 'view', workouts: 'apply' })).toBe(false)
  const { Client } = await import('@modelcontextprotocol/sdk/client/index.js')
  const { InMemoryTransport } = await import('@modelcontextprotocol/sdk/inMemory.js')
  const server = buildServer()
  const client = new Client({ name: 'day-tools-test', version: '1' })
  const [a, b] = InMemoryTransport.createLinkedPair()
  await Promise.all([server.connect(b), client.connect(a)])
  try {
    const tool = (await client.listTools()).tools.find(t => t.name === 'plan_days')
    expect(tool.annotations).toMatchObject({ readOnlyHint: false, destructiveHint: false })
    expect(tool.inputSchema.properties.days.items.properties.plan).toBeDefined()
  } finally {
    await client.close()
    await server.close()
  }
})
