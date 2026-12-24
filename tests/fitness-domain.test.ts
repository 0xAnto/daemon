import { describe, expect, test } from 'bun:test'
import { DAYS, dateIn, safeTimezone } from '../skills/fitness/src/domain/dates'
import { planStatus } from '../skills/fitness/src/domain/plan'
import { planView, type PlanView } from '../skills/fitness/src/domain/plan-view'
import { estimate1rm, liftHistories, normalizeExercise, personalRecords } from '../skills/fitness/src/domain/strength'
import { formatPace, type Workout, type WorkoutSet } from '../skills/fitness/src/domain/workout'

const lift = (date: string, name: string, ...sets: WorkoutSet[]): Workout => ({
  id: `${date}-${name}`,
  type: 'strength',
  date,
  exercises: [{ name, sets }],
})

describe('pace and dates', () => {
  test('pace carries 60 seconds into the minutes', () => {
    expect(formatPace(41.99, 7)).toBe('6:00')
  })

  test('the date follows the time zone, and a bad zone falls back to UTC', () => {
    const instant = new Date('2026-03-01T23:30:00Z')
    expect(dateIn('Europe/Berlin', instant)).toBe('2026-03-02')
    expect(dateIn(safeTimezone('Mars/Olympus'), instant)).toBe('2026-03-01')
  })
})

describe('strength', () => {
  test('different spellings are one lift, and pull-ups stay apart from chin-ups', () => {
    expect(['bench', 'Bench Press', 'flat bench'].map(normalizeExercise)).toEqual(Array(3).fill('Bench press'))
    expect(['pullups', 'pull up'].map(normalizeExercise)).toEqual(['Pull-up', 'Pull-up'])
    expect(normalizeExercise('chin-ups')).toBe('Chin-up')
    expect(normalizeExercise('Bicep Curls')).toBe('Bicep curl')
  })

  test('1RM estimate: a single is the load, and there is none above 12 reps', () => {
    expect(estimate1rm(100, 1)).toBe(100)
    expect(estimate1rm(90, 10)).toBe(120)
    expect(estimate1rm(60, 13)).toBeUndefined()
  })

  test('history is per date, oldest first, and best is the highest estimate, not the heaviest load', () => {
    const [bench] = liftHistories([
      lift('2026-03-09', 'bench', { reps: 1, weight_kg: 90 }),
      lift('2026-03-02', 'Bench Press', { reps: 10, weight_kg: 80 }, { reps: 8, weight_kg: 80 }),
      { id: 'old', type: 'strength', date: '2026-01-01', exercises: ['bench'] },
    ])
    expect(bench.best).toEqual({ e1rmKg: 106.7, weightKg: 80, reps: 10, date: '2026-03-02' })
    expect(bench.history).toEqual([
      { date: '2026-03-02', e1rmKg: 106.7, topWeightKg: 80, topReps: 10, volumeKg: 1440 },
      { date: '2026-03-09', e1rmKg: 90, topWeightKg: 90, topReps: 1, volumeKg: 90 },
    ])
  })

  test('a heavy set above 12 reps is better than a light set below it', () => {
    const [press] = liftHistories([lift('2026-03-02', 'leg press', { reps: 10, weight_kg: 40 }, { reps: 15, weight_kg: 120 })])
    expect(press.best).toEqual({ weightKg: 120, reps: 15, date: '2026-03-02' })
  })

  test('bodyweight lifts rank by reps and have no 1RM estimate', () => {
    const [pullups] = liftHistories([
      lift('2026-03-02', 'pull ups', { reps: 10 }),
      lift('2026-03-09', 'pull-up', { reps: 4, weight_kg: 20 }),
    ])
    expect(pullups.best).toEqual({ reps: 10, date: '2026-03-02' })
  })

  test('a 1RM record names the set that gives the estimate, not a set above 12 reps', () => {
    const before = [lift('2026-03-02', 'bench', { reps: 8, weight_kg: 100 })]
    const [record] = personalRecords(before, lift('2026-03-09', 'bench', { reps: 10, weight_kg: 100 }, { reps: 15, weight_kg: 100 }))
    expect(record).toMatchObject({ kind: 'e1rm', value: 133.3, reps: 10, weightKg: 100 })
  })

  test('records: more load or more reps count, a repeat and a first entry do not', () => {
    const before = [lift('2026-03-02', 'bench', { reps: 5, weight_kg: 80 }), lift('2026-03-02', 'pull up', { reps: 6 })]
    const kinds = (w: Workout) => personalRecords(before, w).map((r) => [r.exercise, r.kind, r.value, r.previous])

    expect(kinds(lift('2026-03-09', 'bench', { reps: 2, weight_kg: 85 }))).toEqual([['Bench press', 'weight', 85, 80]])
    expect(kinds(lift('2026-03-09', 'bench', { reps: 8, weight_kg: 80 }))).toEqual([['Bench press', 'e1rm', 101.3, 93.3]])
    expect(kinds(lift('2026-03-09', 'pullups', { reps: 8 }))).toEqual([['Pull-up', 'reps', 8, 6]])
    expect(kinds(lift('2026-03-09', 'bench', { reps: 5, weight_kg: 80 }))).toEqual([])
    expect(kinds(lift('2026-03-09', 'bench', { reps: 15, weight_kg: 40 }))).toEqual([])
    expect(kinds(lift('2026-03-09', 'bench', { reps: 15, weight_kg: 80 }))).toEqual([['Bench press', 'reps', 15, 5]])
    expect(kinds(lift('2026-03-09', 'squat', { reps: 5, weight_kg: 100 }))).toEqual([])
  })
})

describe('plan status', () => {
  const week = (n: number) => ({
    week: n,
    focus: `Week ${n}`,
    sessions: [
      { day: 'thu', type: 'Run', description: 'tempo' },
      { day: 'Monday', type: 'run', description: 'easy' },
      { day: 'Tuesday', type: 'weights', description: 'lift' },
      { day: 'Wednesday', type: 'rest', description: 'rest' },
      { day: 'Friday', type: 'gym', description: 'lift' },
    ],
  })
  // 2026-03-03 is a Tuesday.
  const plan = {
    id: 'p',
    createdAt: new Date('2026-01-01T00:00:00Z'),
    data: { name: 'Plan', goal: 'g', weeks: 2, start_date: '2026-03-03', schedule: [week(1), week(2)] },
  }
  const done = (id: string, date: string, type: string): Workout => ({ id, date, type })
  const status = (today: string, workouts: Workout[] = []) => planStatus(plan, workouts, today, 'UTC')

  test('drops sessions before the start and matches each workout once by date and type', () => {
    const result = status('2026-03-06', [
      done('a', '2026-03-03', 'strength'),
      done('b', '2026-03-05', 'strength'),
    ])
    expect(result.schedule[0].sessions.map((s) => [s.date, s.type, s.status, s.workoutId])).toEqual([
      ['2026-03-03', 'strength', 'done', 'a'],
      ['2026-03-04', 'rest', 'rest', undefined],
      ['2026-03-05', 'run', 'missed', undefined],
      ['2026-03-06', 'strength', 'today', undefined],
    ])
    expect(result.schedule[1].sessions[0]).toMatchObject({ date: '2026-03-09', day: 'Monday', status: 'upcoming' })
    expect([result.currentWeek, result.completed, result.planned]).toEqual([1, 1, 2])
  })

  test('a done session today counts as planned and completed', () => {
    const result = status('2026-03-03', [done('a', '2026-03-03', 'strength')])
    expect([result.completed, result.planned]).toEqual([1, 1])
  })

  test('the current week is 0 before the start and weeks + 1 after the end', () => {
    expect(['2026-03-02', '2026-03-09', '2026-04-01'].map((d) => status(d).currentWeek)).toEqual([0, 2, 3])
  })

  test('an old plan without start_date uses the creation date in the user time zone', () => {
    const old = { ...plan, createdAt: new Date('2026-03-02T23:30:00Z'), data: { schedule: [week(1)] } }
    expect(planStatus(old, [], '2026-03-03', 'Europe/Berlin').startDate).toBe('2026-03-03')
  })
})

describe('plan view', () => {
  type Session = [day: string, type: string, intensity?: string, km?: number]
  const plan = (weeks: Session[][], startDate = '2026-03-02') => ({
    id: 'p',
    createdAt: new Date('2026-01-01T00:00:00Z'),
    data: {
      weeks: weeks.length,
      start_date: startDate,
      schedule: weeks.map((sessions, i) => ({
        week: i + 1,
        focus: '',
        sessions: sessions.map(([day, type, intensity, distance_km]) => ({ day, type, description: '', intensity, distance_km })),
      })),
    },
  })
  const run = (date: string, km = 5): Workout => ({ id: `run-${date}`, date, type: 'run', distance_km: km })
  // 2026-03-02 is a Monday.
  const view = (weeks: Session[][], today: string, workouts: Workout[] = [], startDate?: string) =>
    planView(plan(weeks, startDate), workouts, today, 'UTC')

  test('a missed session can move to the rest of its week, with a warning for each bad day', () => {
    const { moves } = view(
      [
        [['Tuesday', 'run', 'hard'], ['Thursday', 'strength', 'easy'], ['Saturday', 'hiit', 'hard']],
        [['Monday', 'run', 'hard']],
      ],
      '2026-03-04',
    )
    expect(moves['1-0']).toEqual([
      { day: 'Wednesday', date: '2026-03-04', warnings: [], best: true },
      { day: 'Thursday', date: '2026-03-05', warnings: ['Same day as your easy strength session'] },
      { day: 'Friday', date: '2026-03-06', warnings: ['Next to your hard HIIT session on Saturday'] },
      { day: 'Saturday', date: '2026-03-07', warnings: ['Same day as your hard HIIT session'] },
      {
        day: 'Sunday',
        date: '2026-03-08',
        warnings: ['Next to your hard HIIT session on Saturday', 'Next to your hard run on Monday'],
      },
    ])
  })

  test('done and rest sessions, past weeks, and days before the start have no moves', () => {
    const { moves } = view([[['Thursday', 'run'], ['Friday', 'rest'], ['Saturday', 'yoga']]], '2026-03-02', [], '2026-03-05')
    expect(Object.keys(moves)).toEqual(['1-0', '1-2'])
    expect(moves['1-0'].map((m) => m.day)).toEqual(['Friday', 'Saturday', 'Sunday'])
    expect(view([[['Monday', 'run']], [['Monday', 'run']]], '2026-03-10', [run('2026-03-09')]).moves).toEqual({})
  })

  test('a move that fills the last rest day has a warning', () => {
    const week: Session[] = [['Monday', 'walk'], ['Monday', 'yoga'], ...DAYS.slice(1, 6).map((d): Session => [d, 'walk'])]
    const sunday = view([week], '2026-03-02').moves['1-1'].at(-1)
    expect(sunday).toEqual({ day: 'Sunday', date: '2026-03-08', warnings: ['No rest day is left in this week'] })
  })

  test('a session cannot move to today if it takes the workout of a different session', () => {
    const week: Session[] = [['Monday', 'run'], ['Tuesday', 'run'], ['Friday', 'run']]
    const days = view([week], '2026-03-03', [run('2026-03-03')]).moves['1-0'].map((m) => m.day)
    expect(days).toEqual(['Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'])
  })

  test('the load counts results of the week, and rest does not count', () => {
    const { schedule } = view([[['Monday', 'run', 'easy', 6], ['Tuesday', 'rest'], ['Friday', 'run', 'easy', 8]]], '2026-03-03', [
      run('2026-03-02', 6.4),
    ])
    expect(schedule[0].load).toEqual({ sessions: 2, done: 1, plannedKm: 14, doneKm: 6.4, plannedMin: 0, doneMin: 0 })
  })

  const easyWeek = (km: number): Session[] => [['Monday', 'run', 'easy', km]]
  test.each<[string, PlanView, unknown[]]>([
    [
      'a missed session that still fits moves to the best day',
      view([[['Monday', 'run', 'easy'], ['Wednesday', 'yoga']]], '2026-03-04'),
      [{ kind: 'missed', sessionIds: ['1-0'], action: { type: 'move', sessionId: '1-0', toDay: 'Thursday' } }],
    ],
    [
      'a missed session with no good day left gives nothing',
      view([[['Monday', 'run'], ['Sunday', 'yoga']]], '2026-03-08'),
      [],
    ],
    [
      'hard days in a row, also from Sunday to Monday',
      view([[['Sunday', 'strength', 'hard']], [['Monday', 'run', 'hard']]], '2026-03-02'),
      [{ kind: 'hard_days', sessionIds: ['1-0', '2-0'], action: { type: 'move', sessionId: '2-0', toDay: 'Tuesday' } }],
    ],
    ['two hard strength days in a row are normal', view([[['Monday', 'strength', 'hard'], ['Tuesday', 'strength', 'hard']]], '2026-03-02'), []],
    ['a clear step up in running', view([easyWeek(10), easyWeek(14)], '2026-03-02'), [{ kind: 'volume', week: 2 }]],
    ['a small step up in running', view([easyWeek(10), easyWeek(12)], '2026-03-02'), []],
    ['the return from a light week is not a step up', view([easyWeek(20), easyWeek(12), easyWeek(20)], '2026-03-09'), []],
    [
      'a short first week is not a base for a comparison',
      view([[['Monday', 'run', 'easy', 10], ['Friday', 'run', 'easy', 5]], easyWeek(15)], '2026-03-04', [], '2026-03-04'),
      [],
    ],
    ['a lighter last week', view([easyWeek(20), easyWeek(10)], '2026-03-02'), [{ kind: 'taper', week: 2 }]],
    [
      'a complete week',
      view([[['Monday', 'run'], ['Tuesday', 'run']]], '2026-03-03', [run('2026-03-02'), run('2026-03-03', 7.5)]),
      [{ kind: 'on_track', title: '2 of 2 sessions done', detail: expect.stringContaining('12.5 km') }],
    ],
    ['a plan that ended', view([[['Monday', 'run']]], '2026-03-20'), []],
  ])('insights: %s', (_name, { insights }, expected) => {
    expect(insights).toHaveLength(expected.length)
    expect(insights).toMatchObject(expected as object[])
  })
})
