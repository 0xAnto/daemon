import { describe, expect, test } from 'bun:test'
import { Hono } from 'hono'
import { fitness } from '../services/gateway/src/routes/fitness'
import type { AuthEnv } from '../services/gateway/src/middleware/auth'
import { ToolExecutor } from '../services/agent-runtime/src/tools/executor'
import { ToolRegistry } from '../services/agent-runtime/src/tools/registry'
import { fitnessManifest } from '../skills/fitness/src/manifest'
import { addDays, dateIn, mondayOf, weekday, DAYS } from '../skills/fitness/src/domain/dates'
import type { ToolContext, ToolDefinition } from '../packages/shared/src'
import { createTestUser, testDb } from './fixtures/db'

const registry = new ToolRegistry()
registry.registerSkill(fitnessManifest)
const executor = new ToolExecutor(registry)
const tool = (name: string): ToolDefinition => registry.getTool(name)!

async function run(name: string, args: unknown, ctx: ToolContext): Promise<any> {
  const { result, error } = await executor.execute(name, 'call', args, ctx)
  if (error) throw new Error(error)
  return result
}

const newContext = async (timezone = 'UTC'): Promise<ToolContext> => ({ userId: await createTestUser(), timezone })

const plan = (name: string, extra: Record<string, unknown> = {}) => ({
  name,
  goal: 'Run 10 km',
  weeks: 8,
  sessions_per_week: 4,
  schedule: Array.from({ length: 8 }, (_, i) => ({
    week: i + 1,
    focus: 'Base building',
    sessions: DAYS.slice(0, 4).map((day) => ({ day, type: 'run', description: 'Easy run at a talking pace' })),
  })),
  ...extra,
})

/** The fitness routes with this user as the owner. */
function appFor(userId: string) {
  const app = new Hono<AuthEnv>()
  app.use(async (c, next) => {
    c.set('userId', userId)
    await next()
  })
  return app.route('/', fitness)
}

describe('log_workout', () => {
  test('logs strength work without a duration, dated in the user time zone, and reports records', async () => {
    const ctx = await newContext('Pacific/Kiritimati')
    const bench = (weight_kg: number) => ({
      type: 'strength',
      exercises: [{ name: 'flat bench', sets: [{ reps: 5, weight_kg }] }],
    })

    expect((await run('log_workout', bench(80), ctx)).personal_records).toEqual([])
    const second = await run('log_workout', bench(85), ctx)
    expect(second.personal_records).toMatchObject([{ exercise: 'Bench press', kind: 'weight', value: 85 }])

    const sql = await testDb()
    const [row] = await sql`SELECT data FROM skill_data WHERE id = ${second.workout_id}`
    expect(row.data.date).toBe(dateIn('Pacific/Kiritimati'))
  })

  test('adds the same workout of one day again only if the user did it two times', async () => {
    const ctx = await newContext()
    const workout = (reps: number, extra: Record<string, unknown> = {}) => ({
      type: 'strength',
      exercises: [{ name: 'bench', sets: [{ reps, weight_kg: 80 }] }],
      ...extra,
    })
    const count = async () => {
      const sql = await testDb()
      return (await sql`SELECT id FROM skill_data WHERE user_id = ${ctx.userId}`).length
    }

    await run('log_workout', workout(5), ctx)
    const again = await run('log_workout', workout(5, { notes: 'Other words', date: dateIn('UTC') }), ctx)
    expect(again.message).toContain('already in the log')
    expect(await count()).toBe(1)

    await run('log_workout', workout(6), ctx)
    await run('log_workout', workout(5, { repeated: true }), ctx)
    expect(await count()).toBe(3)
  })

  test('refuses an impossible date and cardio without duration or distance', async () => {
    const ctx = await newContext()
    const impossible = await run('log_workout', { type: 'strength', date: '2026-02-31' }, ctx)
    expect(impossible).toMatchObject({ success: false })
    expect(impossible.message).toContain('2026-02-31')
    const tomorrow = addDays(dateIn('UTC'), 1)
    expect(await run('log_workout', { type: 'yoga', date: tomorrow }, ctx)).toMatchObject({ success: false })
    expect(await run('log_workout', { type: 'run' }, ctx)).toMatchObject({ success: false })
    expect(await run('log_workout', { type: 'run', distance_km: 5 }, ctx)).toMatchObject({ success: true })
  })
})

describe('training plans', () => {
  test('replacing a plan needs approval, keeps one active plan, and get_plan gives the IDs', async () => {
    const ctx = await newContext()
    expect(await tool('save_training_plan').requiresApproval!(plan('First'), ctx)).toBeNull()
    const first = await run('save_training_plan', plan('First'), ctx)

    const summary = await tool('save_training_plan').requiresApproval!(plan('Second'), ctx)
    expect(summary).toContain('"First"')
    expect(summary).toContain('"Second"')
    const second = await run('save_training_plan', plan('Second'), ctx)

    const result = await run('get_plan', {}, ctx)
    expect(result.plan_id).toBe(second.plan_id)
    expect(result.plans).toEqual([
      { id: second.plan_id, name: 'Second', active: true },
      { id: first.plan_id, name: 'First', active: false },
    ])
  })

  test('a bad plan input asks for no approval and changes nothing', async () => {
    const ctx = await newContext()
    await run('save_training_plan', plan('Kept'), ctx)
    const bad = plan('Bad', { start_date: '2026-02-31' })

    expect(await tool('save_training_plan').requiresApproval!(bad, ctx)).toBeNull()
    expect(await run('save_training_plan', bad, ctx)).toMatchObject({ success: false })
    const [week] = plan('Bad').schedule
    expect(await run('save_training_plan', plan('Bad', { schedule: [week, week] }), ctx)).toMatchObject({ success: false })
    expect((await run('get_plan', {}, ctx)).plans).toMatchObject([{ name: 'Kept', active: true }])
  })

  test('a plan never starts with an empty first week, and the result names the days that a start date skips', async () => {
    const ctx = await newContext()
    const today = dateIn('UTC')
    // Monday sessions only: no session is left in this week, except on a Monday.
    const mondays = plan('Mondays', {
      schedule: [{ week: 1, focus: 'Base', sessions: [{ day: 'Monday', type: 'run', description: 'Easy' }] }],
    })
    await run('save_training_plan', mondays, ctx)
    const { week } = await run('get_plan', { focus: 'this_week' }, ctx)
    const monday = mondayOf(today)
    const sql = await testDb()
    const [row] = await sql`SELECT data->>'start_date' AS start FROM skill_data WHERE user_id = ${ctx.userId}`
    expect(row.start).toBe(today === monday ? today : addDays(monday, 7))
    if (week) expect(week.sessions).toHaveLength(1)

    const late = await run('save_training_plan', plan('Late', { start_date: addDays(monday, 2) }), ctx)
    expect(late.message).toContain('Monday, Tuesday')
  })

  test('delete names the plan, and an ID that is not a UUID is a clear result', async () => {
    const ctx = await newContext()
    const { plan_id } = await run('save_training_plan', plan('Mine'), ctx)
    const remove = tool('delete_training_plan')

    expect(await remove.requiresApproval!({ plan_id }, ctx)).toContain('"Mine"')
    expect(await remove.requiresApproval!({ plan_id }, await newContext())).toBeNull()
    expect(await remove.requiresApproval!({ plan_id: 'my plan' }, ctx)).toBeNull()
    expect(await run('delete_training_plan', { plan_id: 'my plan' }, ctx)).toMatchObject({ success: false })
    expect(await run('delete_training_plan', { plan_id }, ctx)).toMatchObject({ success: true })
  })

  test('get_plan returns goals from both categories and different data for each focus', async () => {
    const ctx = await newContext()
    const sql = await testDb()
    for (const [category, key] of [['goals', 'race'], ['fitness', 'goal'], ['fitness', 'bench_goal'], ['fitness', 'level']]) {
      await sql`INSERT INTO profile_memory (user_id, category, key, value, source) VALUES (${ctx.userId}, ${category}, ${key}, 'x', 'test')`
    }
    await run('save_training_plan', plan('Mine', { start_date: mondayOf(dateIn('UTC')) }), ctx)

    const goals = await run('get_plan', { focus: 'goals' }, ctx)
    expect(goals.goals.map((g: any) => g.key).sort()).toEqual(['bench_goal', 'goal', 'race'])
    const week = await run('get_plan', { focus: 'this_week' }, ctx)
    expect(week.week.week).toBe(1)
    expect(week.week.sessions.map((s: any) => s.id)).toEqual(['1-0', '1-1', '1-2', '1-3'])
    const nextWeek = await run('get_plan', { focus: 'this_week', week: 2 }, ctx)
    expect(nextWeek.week.sessions[0].id).toBe('2-0')
    expect(week.goals).toBeUndefined()
    const today = await run('get_plan', { focus: 'today' }, ctx)
    expect(today.sessions_today.every((s: any) => s.date === today.date)).toBe(true)
    expect(today.week).toBeUndefined()
  })
})

describe('progress, prompt context, and routes', () => {
  async function seeded() {
    const ctx = await newContext()
    const monday = mondayOf(dateIn('UTC'))
    await run('save_training_plan', plan('Mine', { start_date: addDays(monday, -14) }), ctx)
    for (let daysAgo = 14; daysAgo > 6; daysAgo--) {
      await run('log_workout', { type: 'run', duration_min: 30, distance_km: 5, date: addDays(monday, -daysAgo) }, ctx)
    }
    for (const name of ['bench', 'squat', 'deadlift', 'overhead press', 'barbell row', 'pull-up']) {
      const sets = Array.from({ length: 4 }, () => ({ reps: 5, weight_kg: 60 }))
      await run('log_workout', { type: 'strength', exercises: [{ name, sets }] }, ctx)
    }
    return ctx
  }

  test('get_progress gives lift bests and planned versus completed sessions', async () => {
    const ctx = await seeded()
    const progress = await run('get_progress', { days: 60 }, ctx)
    expect(progress.lifts).toHaveLength(6)
    expect(progress.plan.sessions_done_since_start).toBe(5)
    expect(progress.plan.sessions_due_since_start).toBeGreaterThanOrEqual(8)
  })

  test('the prompt context names the plan and stays under about 500 tokens', async () => {
    const context = await fitnessManifest.buildContext!(await seeded())
    expect(context).toContain('"Mine"')
    expect(context).toContain('week 3 of 8')
    expect(context).toContain('Bench press')
    expect(context.length).toBeLessThan(2000)
  })

  test('the routes return the contract shapes and accept an invalid time zone', async () => {
    const app = appFor((await seeded()).userId)
    const planResponse = await app.request('/v1/fitness/plan?timezone=Not/AZone')
    expect(planResponse.status).toBe(200)
    expect(((await planResponse.json()) as any).plan).toMatchObject({ name: 'Mine', currentWeek: 3 })
    const strength = (await (await app.request('/v1/fitness/strength')).json()) as any
    expect(strength.lifts.map((l: any) => l.exercise)).toContain('Deadlift')
  })
})

describe('schedule changes', () => {
  const session = (day: string, type = 'run', intensity = 'easy') => ({ day, type, description: `${day} ${type}`, intensity })
  const thisMonday = () => mondayOf(dateIn('UTC'))

  async function saved(startDate: string, sessions: unknown[]) {
    const ctx = await newContext()
    const schedule = [{ week: 1, focus: 'Base', sessions }]
    const { plan_id: planId } = await run('save_training_plan', plan('Mine', { weeks: 1, start_date: startDate, schedule }), ctx)
    const app = appFor(ctx.userId)
    const send = async (method: string, path: string, body?: object) => {
      const res = await app.request(`/v1/fitness/${path}`, {
        method,
        body: method === 'POST' ? JSON.stringify({ planId, timezone: 'UTC', ...body }) : undefined,
      })
      return { status: res.status, body: (await res.json()) as any }
    }
    const data = async () => (await (await testDb())`SELECT data FROM skill_data WHERE id = ${planId}`)[0].data
    return { ctx, planId, send, data }
  }
  const statuses = (body: any) => body.plan.schedule[0].sessions.map((s: any) => [s.id, s.day, s.status])

  test('a move changes only the day of one session, and a move back restores the plan', async () => {
    const { send, data } = await saved(addDays(thisMonday(), 7), [session('Tuesday'), session('Thursday', 'strength')])
    const before = await data()

    const moved = await send('POST', 'plan/move', { sessionId: '1-0', fromDay: 'Tuesday', toDay: 'Friday' })
    expect(moved.status).toBe(200)
    expect(statuses(moved.body)).toEqual([['1-1', 'Thursday', 'upcoming'], ['1-0', 'Friday', 'upcoming']])
    const expected = structuredClone(before)
    expected.schedule[0].sessions[0].day = 'Friday'
    expect(await data()).toEqual(expected)

    expect((await send('POST', 'plan/move', { sessionId: '1-0', fromDay: 'Friday', toDay: 'Tuesday' })).status).toBe(200)
    expect(await data()).toEqual(before)
  })

  test('a move from an old state is a conflict, and an impossible day is refused', async () => {
    const { send, data } = await saved(addDays(thisMonday(), 7), [session('Tuesday')])
    const before = await data()
    const move = { sessionId: '1-0', fromDay: 'Tuesday', toDay: 'Friday' }
    const status = async (change: object) => (await send('POST', 'plan/move', { ...move, ...change })).status

    expect(await status({ fromDay: 'Monday' })).toBe(409)
    expect(await status({ planId: crypto.randomUUID() })).toBe(409)
    expect(await status({ sessionId: '9-9' })).toBe(409)
    expect(await status({ toDay: 'Tuesday' })).toBe(400)
    expect(await status({ toDay: 'Someday' })).toBe(400)
    expect(await data()).toEqual(before)
  })

  test('move_session runs without approval and returns the warnings', async () => {
    const { ctx } = await saved(addDays(thisMonday(), 7), [session('Tuesday', 'run', 'hard'), session('Friday', 'hiit', 'hard')])
    expect(await executor.approvalSummary('move_session', { session_id: '1-0', from_day: 'Tuesday', to_day: 'Thursday' }, ctx)).toBeNull()
    const result = await run('move_session', { session_id: '1-0', from_day: 'Tuesday', to_day: 'Thursday' }, ctx)
    expect(result).toMatchObject({ success: true, warnings: ['Next to your hard HIIT session on Friday'] })
    expect(result.message).toContain('from Tuesday to Thursday')
  })

  test('move_session with a wrong pair of id and day changes nothing and lists the sessions', async () => {
    const { ctx, data } = await saved(addDays(thisMonday(), 7), [session('Tuesday'), session('Friday', 'strength')])
    const before = await data()
    for (const session_id of ['1-1', '9-9']) {
      const result = await run('move_session', { session_id, from_day: 'Tuesday', to_day: 'Thursday' }, ctx)
      expect(result).toMatchObject({ success: false, message: expect.stringContaining('1-0 Tuesday run, 1-1 Friday strength') })
    }
    expect(await data()).toEqual(before)
  })

  test('complete logs the workout for the chosen session one time, and delete undoes it', async () => {
    // Last week, so that each session is in the past. Two runs are on the same day.
    const { send } = await saved(addDays(thisMonday(), -7), [session('Tuesday'), session('Tuesday')])
    const complete = (sessionId: string) => send('POST', 'plan/complete', { sessionId, durationMin: 30, distanceKm: 5 })

    const second = await complete('1-1')
    expect(statuses(second.body)).toEqual([['1-0', 'Tuesday', 'missed'], ['1-1', 'Tuesday', 'done']])
    expect(second.body.plan.schedule[0].sessions[1].workout).toMatchObject({
      id: second.body.workoutId,
      distanceKm: 5,
      pacePerKm: '6:00',
    })

    const doubleClick = await Promise.all([complete('1-0'), complete('1-0')])
    expect(doubleClick.map((r) => r.status).sort()).toEqual([200, 409])

    expect((await send('DELETE', `workouts/${second.body.workoutId}`)).status).toBe(200)
    expect((await send('DELETE', `workouts/${second.body.workoutId}`)).status).toBe(404)
    expect(statuses((await send('GET', 'plan')).body)).toEqual([
      ['1-0', 'Tuesday', 'done'],
      ['1-1', 'Tuesday', 'missed'],
    ])
  })

  test('complete logs a session of today with the date of today', async () => {
    const today = dateIn('UTC')
    const { send } = await saved(today, [session(DAYS[weekday(today)], 'yoga')])
    const { body } = await send('POST', 'plan/complete', { sessionId: '1-0' })
    expect(body.plan.schedule[0].sessions).toMatchObject([{ date: today, status: 'done' }])
  })

  test('complete refuses a future session, a rest day, and a run without a result', async () => {
    const future = await saved(addDays(thisMonday(), 7), [session('Tuesday')])
    expect((await future.send('POST', 'plan/complete', { sessionId: '1-0', distanceKm: 5 })).status).toBe(409)
    const past = await saved(addDays(thisMonday(), -7), [session('Tuesday'), session('Friday', 'rest')])
    expect((await past.send('POST', 'plan/complete', { sessionId: '1-1' })).status).toBe(409)
    const noResult = await past.send('POST', 'plan/complete', { sessionId: '1-0' })
    expect(noResult).toMatchObject({ status: 400, body: { error: expect.stringContaining('duration or a distance') } })
  })

  test('the workout route does not delete a plan', async () => {
    const { send, planId, data } = await saved(thisMonday(), [session('Tuesday')])
    expect((await send('DELETE', `workouts/${planId}`)).status).toBe(404)
    expect(await data()).toMatchObject({ name: 'Mine' })
  })
})
