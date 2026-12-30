import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, setSystemTime, test } from 'bun:test'
import { applyChanges, hasAmounts, weekAdjustment, type SessionValues } from '../skills/fitness/src/domain/plan-change'
import { planView } from '../skills/fitness/src/domain/plan-view'
import { currentReview, weekReview, type Feel, type WeekReview } from '../skills/fitness/src/domain/review'
import type { Workout } from '../skills/fitness/src/domain/workout'
import { testDb } from './fixtures/db'
import { createOwner, request, sendChat } from './fixtures/gateway'
import { completed, functionCall, message, startModelApi } from './fixtures/model-api'

type Session = { day: string; type: string; description: string; distance_km?: number; duration_min?: number; intensity?: string }

const run = (day: string, description: string, distance_km: number, intensity = 'easy'): Session => ({
  day,
  type: 'run',
  description,
  distance_km,
  intensity,
})
const lift = (day: string, intensity = 'moderate'): Session => ({
  day,
  type: 'strength',
  description: 'Squat 3x5',
  duration_min: 45,
  intensity,
})

const week1 = [run('Tuesday', 'Easy run', 5), run('Thursday', 'Tempo run', 6, 'hard'), lift('Friday'), run('Sunday', 'Long run', 10)]
const week2 = [run('Tuesday', 'Easy run', 5), run('Thursday', 'Tempo run', 7, 'hard'), lift('Friday'), run('Sunday', 'Long run', 12)]

// 2026-03-02 is a Monday.
const planData = (...weeks: Session[][]) => ({
  name: '10K',
  goal: 'Run 10 km',
  weeks: weeks.length,
  start_date: '2026-03-02',
  active: true,
  schedule: weeks.map((sessions, i) => ({ week: i + 1, focus: `Focus ${i + 1}`, sessions })),
})
const planRow = (...weeks: Session[][]) => ({ id: 'p', createdAt: new Date('2026-03-01T00:00:00Z'), data: planData(...weeks) })

const ran = (date: string, distance_km: number, extra: Partial<Workout> = {}): Workout => ({
  id: `${date}-run`,
  type: 'run',
  date,
  distance_km,
  duration_min: distance_km * 6,
  ...extra,
})
const lifted: Workout = { id: 'lift', type: 'strength', date: '2026-03-06', duration_min: 45 }
const easyDone = ran('2026-03-03', 5)
const tempoDone = ran('2026-03-05', 6)
const longDone = ran('2026-03-08', 10)
const allDone = [easyDone, tempoDone, lifted, longDone]
/** A usual week before the plan, with 21 km. */
const before = [ran('2026-02-24', 5), ran('2026-02-26', 6), ran('2026-03-01', 10)]

const changesOf = (review: WeekReview | null) =>
  review!.changes.map(({ sessionId, after }) => [sessionId, after.type, after.distanceKm ?? null, after.intensity])

describe('suggested changes', () => {
  const taper = [run('Tuesday', 'Easy run', 4), run('Thursday', 'Tempo run', 4, 'hard'), run('Sunday', 'Long run', 6)]
  const race = [run('Tuesday', 'Easy run', 5), run('Thursday', 'Tempo run', 7, 'hard'), run('Sunday', '10K race', 10, 'hard')]
  const twoHard = [run('Tuesday', 'Hill intervals', 6, 'hard'), lift('Wednesday', 'hard'), run('Thursday', 'Tempo run', 7, 'hard'), run('Sunday', 'Long run', 11)]

  // The word "race" in a training run does not make a race week.
  const raceWords = [run('Tuesday', 'Easy run in race-day shoes', 5), run('Thursday', 'Tempo run', 7, 'hard'), run('Sunday', 'Long run, practice race nutrition', 12)]
  const mixed: Session[] = [
    { day: 'Monday', type: 'hiit', description: 'Box jumps and burpees', duration_min: 30 },
    { day: 'Tuesday', type: 'strength', description: 'Heavy squats 5x5', duration_min: 45 },
    { day: 'Wednesday', type: 'other', description: 'Football match', duration_min: 90, intensity: 'moderate' },
    { day: 'Thursday', type: 'strength', description: 'Light mobility and core', duration_min: 20, intensity: 'easy' },
    { day: 'Friday', type: 'walk', description: 'Walk', duration_min: 30 },
  ]
  type Case = [name: string, workouts: Workout[], feel: Feel | undefined, next: Session[], expected: ReturnType<typeof changesOf>]
  const cases: Case[] = [
    ['everything done', allDone, undefined, week2, []],
    ['an easy week does not add volume', allDone, 'easy', week2, []],
    ['one missed easy run', [tempoDone, lifted, longDone], undefined, week2, []],
    ['a missed strength session', [easyDone, tempoDone, longDone], undefined, week2, []],
    ['the long run on a different day', [easyDone, tempoDone, lifted, ran('2026-03-07', 10)], undefined, week2, []],
    [
      'no running at all: half of the plan, and the long run is a small step from the longest recent run',
      [...before, lifted],
      undefined,
      week2,
      [['2-0', 'run', 3, 'easy'], ['2-1', 'run', 3.5, 'hard'], ['2-3', 'run', 6, 'easy']],
    ],
    [
      'a missed long run: between the real volume of the last two weeks',
      [...before, easyDone, tempoDone, lifted],
      undefined,
      week2, // 16 km for 24 km
      [['2-0', 'run', 3.5, 'easy'], ['2-1', 'run', 4.5, 'hard'], ['2-3', 'run', 8, 'easy']],
    ],
    [
      'the limit of the long run is lower than the volume limit',
      [ran('2026-03-03', 7), ran('2026-03-05', 7), lifted, ran('2026-03-07', 4)],
      undefined,
      [run('Tuesday', 'Easy run', 5), run('Sunday', 'Long run', 12)],
      [['2-1', 'run', 8, 'easy']],
    ],
    [
      'a hard week: 80% of the real volume, and one hard run stays',
      allDone,
      'hard',
      week2, // 16.8 km for 24 km
      [['2-0', 'run', 3.5, 'easy'], ['2-1', 'run', 5, 'hard'], ['2-3', 'run', 8.5, 'easy']],
    ],
    [
      'a hard week before two hard runs and a hard strength session',
      allDone,
      'hard',
      twoHard,
      [['2-0', 'run', 4, 'hard'], ['2-1', 'strength', null, 'moderate'], ['2-2', 'run', 5, 'easy'], ['2-3', 'run', 7.5, 'easy']],
    ],
    ['a hard week before a taper week', allDone, 'hard', taper, []],
    ['a hard week before a race week', allDone, 'hard', race, []],
    ['low volume before a taper week', [easyDone, longDone], undefined, taper, []],
    [
      'pain: no hard session, also not in a taper week',
      allDone,
      'pain',
      taper,
      [['2-0', 'run', 3, 'easy'], ['2-1', 'run', 3, 'easy'], ['2-2', 'run', 3, 'easy']],
    ],
    [
      'pain: HIIT and other sport stop, and strength that is not easy becomes light',
      allDone,
      'pain',
      mixed,
      [['2-0', 'rest', null, 'rest'], ['2-1', 'strength', null, 'easy'], ['2-2', 'rest', null, 'rest']],
    ],
    [
      'a hard week before training runs that name a race',
      allDone,
      'hard',
      raceWords,
      [['2-0', 'run', 3.5, 'easy'], ['2-1', 'run', 5, 'hard'], ['2-2', 'run', 8.5, 'easy']],
    ],
  ]
  for (const [name, workouts, feel, next, expected] of cases) {
    test(name, () => {
      const review = weekReview(planRow(week1, next), workouts, '2026-03-09', 'UTC', 1, feel)
      expect(changesOf(review)).toEqual(expected)
    })
  }

  test.each([
    ['10K race', true],
    ['Race day: 10 km', true],
    ['Tune-up race in the park', true],
    ['5 km time trial', true],
    ['Long run on the race course', false],
    ['Shakeout before the race', false],
    ['Practice race start', false],
  ])('a hard week changes "%s" only if it is training', (description, isRace) => {
    const next = [run('Tuesday', 'Easy run', 5), run('Sunday', description, 14, 'hard')]
    expect(changesOf(weekReview(planRow(week1, next), allDone, '2026-03-09', 'UTC', 1, 'hard')).length === 0).toBe(isRace)
  })

  test('a plan that starts in the middle of a week: a hard first week does not halve week 2', () => {
    const row = planRow(week1, week2)
    row.data.start_date = '2026-03-06' // Friday, so only the strength session and the long run are left
    const review = weekReview(row, [lifted, longDone], '2026-03-09', 'UTC', 1, 'hard')
    // 80% of the 24 km of week 2.
    expect(changesOf(review)).toEqual([['2-0', 'run', 4, 'easy'], ['2-1', 'run', 5.5, 'hard'], ['2-3', 'run', 9.5, 'easy']])
  })

  test('there is no limit for the long run if a recent run has no distance', () => {
    const minutesOnly = [easyDone, tempoDone].map((w) => ({ ...w, distance_km: undefined }))
    const next = [run('Sunday', 'Long run', 12)]
    const review = weekReview(planRow([week1[0], week1[1], week1[3]], next), minutesOnly, '2026-03-09', 'UTC', 1)!
    expect(review.changes.map((c) => c.reason).join()).not.toContain('long run')
  })

  test('the reason for a shorter long run is true when the step is still large', () => {
    const next = [run('Tuesday', 'Easy run', 5), run('Sunday', 'Long run', 18)]
    const shortRuns = [ran('2026-03-03', 7), ran('2026-03-05', 7), ran('2026-03-07', 4)]
    const [long] = weekReview(planRow(week1, next), shortRuns, '2026-03-09', 'UTC', 1)!.changes
    expect(long.after.distanceKm).toBe(9)
    expect(long.reason).toBe('You did not do the full long run in week 1. Your longest run of the last 4 weeks is 7 km, so this long run is shorter than planned.')
  })

  test('a shorter run never asks for a faster pace', () => {
    const next = [{ ...run('Tuesday', 'Easy run', 5), duration_min: 32 }, run('Sunday', 'Long run', 19)]
    const [easy] = weekReview(planRow(week1, next), allDone, '2026-03-09', 'UTC', 1, 'hard')!.changes
    expect(easy.after).toMatchObject({ distanceKm: 3.5, durationMin: 25 })
  })

  test('one missed easy run changes nothing, also if it is a third of the week', () => {
    const threeEasy = ['Tuesday', 'Thursday', 'Saturday'].map((day) => run(day, 'Easy run', 5))
    const review = (...workouts: Workout[]) => changesOf(weekReview(planRow(threeEasy, threeEasy), workouts, '2026-03-09', 'UTC', 1))
    expect(review(ran('2026-03-03', 5), ran('2026-03-05', 5))).toEqual([])
    expect(review(ran('2026-03-03', 5))).toHaveLength(3)
  })

  test('a distance that is not a half km stays, if no rule makes the run shorter', () => {
    const next = [run('Tuesday', 'Easy run', 5.2), run('Sunday', 'Long run', 12)]
    expect(changesOf(weekReview(planRow(week1, next), allDone, '2026-03-09', 'UTC', 1))).toEqual([])
  })

  test('sessions that are done or in the past do not change, and their distance counts', () => {
    const review = weekReview(planRow(week1, week2), [...allDone, ran('2026-03-10', 5)], '2026-03-11', 'UTC', 1, 'hard')
    // 16.8 km for the week, 5 km are done, so 11.8 km for the 19 km that are left.
    expect(changesOf(review)).toEqual([['2-1', 'run', 4.5, 'hard'], ['2-3', 'run', 7.5, 'easy']])
  })

  test('a run without a distance in the log counts as a run, not as zero km', () => {
    const noDistance = allDone.map((w) => ({ ...w, distance_km: undefined }))
    expect(changesOf(weekReview(planRow(week1, week2), noDistance, '2026-03-09', 'UTC', 1))).toEqual([])
  })

  test('the long run of today is open, not missed', () => {
    const review = weekReview(planRow(week1, week2), [easyDone, tempoDone, lifted], '2026-03-08', 'UTC', 1)
    expect(review).toMatchObject({ status: 'open', changes: [], notes: [{ text: expect.stringContaining('session today') }] })
  })

  test('pain gives safety advice first, with the claim about the knee from its source', () => {
    const { notes, changes } = weekReview(planRow(week1, race), [easyDone, tempoDone, lifted], '2026-03-08', 'UTC', 1, 'pain')!
    expect(notes[0].text).toContain('See a doctor or a physiotherapist if the pain continues')
    expect(notes.map((n) => n.text).join()).not.toContain('Log it first')
    expect(notes[1]).toMatchObject({ text: expect.stringContaining('painful knee'), source: { url: 'https://www.nhs.uk/symptoms/knee-pain/' } })
    expect(changes.some((c) => c.after.intensity === 'hard')).toBe(false)
    expect(changes.at(-1)!.after.description).toContain('only without pain')
  })
})

describe('weeks after a change of the plan', () => {
  const kms = [25, 26, 28, 30, 31, 32]
  /** Week 1 has 25 km: 5 easy, 7.5 tempo, 12.5 long. */
  const weeks = kms.map((km) => [
    run('Tuesday', 'Easy run', km * 0.2),
    run('Thursday', 'Tempo run', km * 0.3, 'hard'),
    run('Sunday', 'Long run', km * 0.5),
  ])
  const dateOf = (week: number, day: number) => new Date(Date.UTC(2026, 2, 2 + (week - 1) * 7 + day)).toISOString().slice(0, 10)

  /** The user does each session of each week, and applies each review. Gives the running of each week, and its hard runs. */
  function live(feels: Feel[], startOf2: (data: any) => any = (data) => data) {
    const row = { ...planRow(...weeks) } as { id: string; createdAt: Date; data: any }
    const workouts: Workout[] = []
    const result: { km: number; long: number; hard: number }[] = []
    for (let week = 1; week <= feels.length + 1; week++) {
      const { sessions } = planView(row, workouts, dateOf(week, 0), 'UTC').schedule[week - 1]
      const distances = sessions.map((s) => s.distanceKm ?? 0)
      result.push({
        km: distances.reduce((a, b) => a + b, 0),
        long: Math.max(...distances),
        hard: sessions.filter((s) => s.intensity === 'hard').length,
      })
      for (const s of sessions) if (s.type === 'run') workouts.push(ran(s.date, s.distanceKm!))
      const feel = feels[week - 1]
      const review = weekReview(row, workouts, dateOf(week + 1, 0), 'UTC', week, feel)
      if (!review || !feel) continue
      row.data = applyChanges(row.data, review.changes.map((c) => ({ sessionId: c.sessionId, values: c.after })))
      if (review.changes.length) row.data.reviews = { ...row.data.reviews, [week]: { status: 'applied', feel, decided_at: '', changes: review.changes } }
      if (week === 1) row.data = startOf2(row.data)
    }
    return result
  }

  test.each<[string, Feel[]]>([
    ['pain', ['pain', 'right', 'right', 'right', 'right']],
    ['a hard week', ['hard', 'right', 'right', 'right', 'right']],
  ])('after %s the running comes back in steps up to the plan', (_, feels) => {
    const result = live(feels)
    expect(result[1].km).toBeLessThan(result[0].km)
    for (let i = 2; i < result.length; i++) {
      expect(result[i].km).toBeGreaterThan(result[i - 1].km)
      expect(result[i].km).toBeLessThanOrEqual(result[i - 1].km * 1.3)
      expect(result[i].long).toBeLessThanOrEqual(Math.max(result[i - 1].long * 1.3, result[i - 1].long + 1))
    }
    expect(result.at(-1)!.km).toBeGreaterThan(kms[5] * 0.85)
  })

  test('after pain, the hard runs come back one week later than the distance', () => {
    expect(live(['pain', 'right', 'right']).map((w) => w.hard)).toEqual([1, 0, 0, 1])
  })

  test('pain again does not add running', () => {
    const [, second, third] = live(['pain', 'pain'])
    expect(third.km).toBeLessThanOrEqual(second.km + 0.5) // the runs are rounded to 0.5 km
  })

  test('a week that adjust_week made much shorter is not a base for the full next week', () => {
    const view = planView(planRow(...weeks), [], '2026-03-09', 'UTC')
    const skipTwo = { week: 2, reason: 'No time', changes: [
      { session_id: '2-1', from_day: 'Thursday', type: 'rest' },
      { session_id: '2-2', from_day: 'Sunday', type: 'rest' },
    ] }
    const adjustment = weekAdjustment(view, skipTwo) as { changes: { sessionId: string; before: SessionValues; after: SessionValues }[] }
    const adjusted = (data: any) => ({
      ...applyChanges(data, adjustment.changes.map((c) => ({ sessionId: c.sessionId, values: c.after }))),
      adjusted: Object.fromEntries(adjustment.changes.map((c) => [c.sessionId, c.before])),
    })
    const [first, second, third, fourth] = live(['right', 'right', 'right'], adjusted)
    expect([first.km, second.km]).toEqual([25, 5.2])
    expect(third.km).toBeLessThan(17) // the mean of 5.2 km and 25 km
    expect(fourth.km).toBeGreaterThan(third.km)
  })
})

describe('descriptions', () => {
  test('a text with distances, times, or repeats is different from a text with an effort number', () => {
    const fixed = ['Tempo: 1.5 km easy, 3 km at 5:40/km', '4x400 m', 'Run for thirty minutes', 'Slower than 10K pace', 'Easy run, zone 2 - 45 min', 'Long run, RPE 4 - 12 km', 'Easy run for an hour', 'Warm up for a mile']
    const free = ['Easy run in zone 2', 'Tempo run at RPE 7-8', 'Easy run, 70% effort', 'Long run on one hill', 'Easy run, zone 2 - 3', 'Easy run at 60-70%']
    expect(fixed.map(hasAmounts)).toEqual(fixed.map(() => true))
    expect(free.map(hasAmounts)).toEqual(free.map(() => false))
  })

  test('a text with numbers never stays with a new distance', () => {
    const next = [
      run('Tuesday', 'Easy 5 km at 6:30/km', 5),
      run('Wednesday', 'Run 5 min, walk 1 min, 6 times', 5),
      run('Thursday', 'Tempo: 1.5 km easy, 4 km at 5:40/km, 1.5 km easy', 7, 'hard'),
      run('Sunday', 'Long run: 12 km, the last 2 km faster', 12, 'moderate'),
    ]
    const review = weekReview(planRow(week1, next), allDone, '2026-03-09', 'UTC', 1, 'hard')!
    // The tempo run and the run-walk stay as they are, so the other two runs carry the cut.
    expect(review.changes.map((c) => [c.sessionId, c.after])).toEqual([
      ['2-0', { type: 'run', description: 'Easy run at a pace that lets you talk in full sentences', distanceKm: 3, durationMin: undefined, intensity: 'easy' }],
      ['2-3', { type: 'run', description: 'Long easy run at a pace that lets you talk in full sentences', distanceKm: 6, durationMin: undefined, intensity: 'easy' }],
    ])
  })
})

describe('review of a week', () => {
  const row = planRow(week1, week2, week2)
  const status = (today: string, workouts = [tempoDone]) => weekReview(row, workouts, today, 'UTC', 1)?.status

  test('it opens on Sunday or when each session is done, and closes after the next Wednesday', () => {
    expect(['2026-03-07', '2026-03-08', '2026-03-11', '2026-03-12'].map((d) => status(d))).toEqual([undefined, 'open', 'open', 'expired'])
    const early = [run('Tuesday', 'Easy run', 5)]
    expect(weekReview(planRow(early, week2), [easyDone], '2026-03-04', 'UTC', 1)?.status).toBe('open')
    expect(currentReview(row, [], '2026-03-11', 'UTC')?.week).toBe(1)
    expect(currentReview(row, [], '2026-03-12', 'UTC')).toBeNull()
  })

  test('the facts include runs outside the plan and the heart rate of the runs', () => {
    const workouts = [
      { ...easyDone, avg_hr: 140 }, // 30 min
      { ...longDone, avg_hr: 149 }, // 60 min
      ran('2026-03-07', 3),
      { ...lifted, avg_hr: 90 },
      { id: 'walk', type: 'walk', date: '2026-03-04', distance_km: 8 },
    ]
    const review = weekReview(row, workouts, '2026-03-16', 'UTC', 1)!
    expect(review.facts).toEqual({ sessionsDone: 3, sessionsPlanned: 4, plannedKm: 21, doneKm: 18, plannedMin: 45, doneMin: 153, avgHr: 146 })
    expect(review.headline).toBe('You did 3 of 4 sessions and ran 18 of 21 km.')
    expect(review.sessions[1]).toMatchObject({ id: '1-1', status: 'missed', planned: { distanceKm: 6 } })
    expect(weekReview(row, workouts, '2026-03-16', 'UTC', 2)!.previous).toEqual(review.facts)
  })

  test('the headline compares only running with running', () => {
    const week = [run('Tuesday', 'Easy run', 5), run('Sunday', 'Long run', 10), { day: 'Friday', type: 'cycling', description: 'Ride', duration_min: 60 }]
    const ride: Workout = { id: 'ride', type: 'cycling', date: '2026-03-06', distance_km: 25, duration_min: 60 }
    expect(weekReview(planRow(week), [easyDone, ride, longDone], '2026-03-09', 'UTC', 1)!.headline).toBe('You did 3 of 3 sessions and ran 15 of 15 km.')
  })

  test('the last week has a review without a next week', () => {
    const review = weekReview(planRow(week1), allDone, '2026-03-09', 'UTC', 1, 'hard')!
    expect(review).toMatchObject({ status: 'open', changes: [], nextWeek: undefined })
  })
})

describe('decisions and adjust_week', () => {
  let api: ReturnType<typeof startModelApi>
  let sql: Awaited<ReturnType<typeof testDb>>
  let ownerId: string
  let planId: string
  beforeAll(async () => {
    api = startModelApi()
    sql = await testDb()
    ownerId = await createOwner()
  })
  beforeEach(async () => {
    setSystemTime(new Date('2026-03-09T09:00:00Z'))
    await sql`DELETE FROM skill_data WHERE user_id = ${ownerId}`
    planId = await insert('training_plan', planData(week1, week2, week2))
    for (const { id: _, ...workout } of allDone) await insert('workout', workout)
  })
  afterEach(() => void setSystemTime())
  afterAll(() => api.stop())

  async function insert(type: string, data: object): Promise<string> {
    const [row] = await sql`
      INSERT INTO skill_data (user_id, skill_id, entity_type, data)
      VALUES (${ownerId}, 'fitness', ${type}, ${sql.json(data as Record<string, any>)}) RETURNING id
    `
    return row.id
  }
  const stored = async () => (await sql`SELECT data FROM skill_data WHERE id = ${planId}`)[0].data
  const nextWeek = async () => (await stored()).schedule[1].sessions
  const send = async (method: string, path: string, body?: object) => {
    const res = await request(method, `/v1/${path}`, body && { planId, week: 1, timezone: 'UTC', ...body })
    return { status: res.status, body: (await res.json()) as any }
  }
  const getReview = async (query = '') => (await send('GET', `fitness/review?timezone=UTC${query}`)).body.review as WeekReview

  test('apply stores the changes and the decision, and undo restores the plan', async () => {
    const original = await stored()
    const review = await getReview('&feel=hard')
    expect(review.nextWeek).toMatchObject({ week: 2, plannedKm: 24, newKm: 17 })

    const applied = await send('POST', 'fitness/review', { version: review.version, feel: 'hard', decision: 'apply' })
    expect(applied.status).toBe(200)
    expect(applied.body.review).toMatchObject({ status: 'applied', feel: 'hard', canUndo: true, nextWeek: { plannedKm: 24, newKm: 17 } })
    expect(applied.body.review.changes).toEqual(review.changes)
    expect(applied.body.plan.schedule[1].load.plannedKm).toBe(17)
    expect((await nextWeek()).map((s: Session) => s.distance_km)).toEqual([3.5, 5, undefined, 8.5])
    expect((await getReview()).status).toBe('applied')
    expect((await send('POST', 'fitness/review', { version: review.version, decision: 'keep' })).status).toBe(409)

    const undone = await send('POST', 'fitness/review/undo', {})
    expect(undone.body.review).toMatchObject({ status: 'open', changes: [] })
    expect(await stored()).toEqual({ ...original, reviews: {} })
    expect((await send('POST', 'fitness/review/undo', {})).status).toBe(409)
  })

  test('the user can apply only some changes, or keep the plan', async () => {
    const { version } = await getReview('&feel=hard')
    const decide = (body: object) => send('POST', 'fitness/review', { version, feel: 'hard', ...body })
    expect((await decide({ decision: 'apply', sessionIds: ['2-9'] })).status).toBe(409)
    const { body } = await decide({ decision: 'apply', sessionIds: ['2-3'] })
    expect(body.review.changes).toMatchObject([{ sessionId: '2-3' }])
    expect((await nextWeek()).map((s: Session) => s.distance_km)).toEqual([5, 7, undefined, 8.5])

    await send('POST', 'fitness/review/undo', {})
    expect((await decide({ decision: 'keep' })).body.review).toMatchObject({ status: 'kept', changes: [], canUndo: true })
    expect((await nextWeek()).map((s: Session) => s.distance_km)).toEqual([5, 7, undefined, 12])
  })

  test('a new workout or a new plan after the review makes a conflict and changes nothing', async () => {
    const { version } = await getReview('&feel=hard')
    const decide = (body: object = {}) => send('POST', 'fitness/review', { version, feel: 'hard', decision: 'apply', ...body })
    const original = await stored()
    expect((await decide({ planId: crypto.randomUUID() })).status).toBe(409)
    await insert('workout', { type: 'run', date: '2026-03-07', distance_km: 4, duration_min: 24 })
    expect(await decide()).toMatchObject({ status: 409, body: { error: expect.stringContaining('changed') } })
    expect(await stored()).toEqual(original)
  })

  test('undo keeps a later move, a later change, and a session that is done', async () => {
    const { version } = await getReview('&feel=hard')
    await send('POST', 'fitness/review', { version, feel: 'hard', decision: 'apply' })
    await send('POST', 'fitness/plan/move', { sessionId: '2-3', fromDay: 'Sunday', toDay: 'Saturday' })
    await insert('workout', { type: 'run', date: '2026-03-10', distance_km: 3.5 })
    await sql`UPDATE skill_data SET data = jsonb_set(data, '{schedule,1,sessions,1,distance_km}', '4') WHERE id = ${planId}`

    setSystemTime(new Date('2026-03-13T09:00:00Z')) // Friday: the review is closed, and the long run is still to do
    expect(await getReview()).toMatchObject({ status: 'applied', canUndo: true })
    expect((await send('POST', 'fitness/review/undo', {})).body.review.status).toBe('expired')
    expect((await nextWeek()).map((s: Session) => [s.day, s.distance_km])).toEqual([
      ['Tuesday', 3.5],
      ['Thursday', 4],
      ['Friday', undefined],
      ['Saturday', 12],
    ])
  })

  const adjustment = (changes: object[], extra: object = {}) => ({ week: 2, reason: 'Less time', changes, ...extra })
  const skip = { session_id: '2-1', from_day: 'Thursday', type: 'rest' }
  const shorter = { session_id: '2-3', from_day: 'Sunday', distance_km: 8 }

  /** The model asks for adjust_week. Returns the approval, or the text that the model got back. */
  async function propose(args: object) {
    api.reply(completed([functionCall('adjust_week', args)]), completed([message('Please look at the card.')]))
    const chunks = await sendChat(crypto.randomUUID(), 'Adjust my week')
    const chunk = chunks.find((c) => c.type === 'approval_required')
    return { approval: chunk?.type === 'approval_required' ? chunk.approval : null, output: api.requests.at(-1)!.input.at(-1).output as string }
  }
  const approve = (id: string) => send('POST', `approvals/${id}`, { decision: 'approve' })

  test('adjust_week waits for approval, and the preview is equal to the saved plan', async () => {
    const { approval } = await propose(adjustment([skip, shorter]))
    expect(approval!.summary).toBe(
      'Change week 2 of "10K". Thursday 12 March: run, 7 km, hard → rest ("Rest day"). Sunday 15 March: run, 12 km, easy → run, 8 km, easy.',
    )
    expect((await nextWeek())[3].distance_km).toBe(12)

    const { body: preview } = await send('GET', `approvals/${approval!.id}/plan?timezone=UTC`)
    expect(preview).toMatchObject({ kind: 'adjust', week: 2, reason: 'Less time' })
    expect(preview.changes.map((c: any) => [c.sessionId, c.after.type, c.after.distanceKm])).toEqual([['2-1', 'rest', undefined], ['2-3', 'run', 8]])
    expect(preview.current.schedule[1].load.plannedKm).toBe(24)

    const resolved = (await approve(approval!.id)).body
    expect(resolved.approval.status).toBe('approved')
    expect(resolved.message).toBe('Approved. Week 2 changed: Thursday 12 March: run, 7 km, hard → rest. Sunday 15 March: run, 12 km, easy → run, 8 km, easy.')
    const { schedule } = (await send('GET', 'fitness/plan?timezone=UTC')).body.plan
    expect(preview.proposed.schedule).toEqual(schedule)
    expect(schedule[1].load.plannedKm).toBe(13)
    expect(await nextWeek()).toHaveLength(4)
  })

  test('each different effect gives a different approval text', async () => {
    const texts = []
    for (const change of [{}, { duration_min: 60 }, { description: 'Flat run' }, { description: 'Hilly run' }, { intensity: 'moderate', description: 'Flat run' }]) {
      texts.push((await propose(adjustment([{ ...shorter, ...change }]))).approval!.summary)
    }
    expect(new Set(texts).size).toBe(texts.length)
  })

  test('get_week_review gives the coach the version for the feeling, and compares running with running', async () => {
    api.reply(completed([functionCall('get_week_review', { feel: 'pain' })]), completed([message('Rest first.')]))
    await sendChat(crypto.randomUUID(), 'My knee hurts')
    const result = JSON.parse(api.requests.at(-1)!.input.at(-1).output)
    expect(result).toMatchObject({ week: 1, feel: 'pain', notes: [expect.stringContaining('See a doctor'), expect.any(String), expect.any(String)] })
    expect(result.suggested_changes.length).toBeGreaterThan(0)

    setSystemTime(new Date('2026-03-15T09:00:00Z'))
    api.reply(completed([functionCall('get_week_review', {})]), completed([message('Good.')]))
    await sendChat(crypto.randomUUID(), 'Review my week')
    expect(JSON.parse(api.requests.at(-1)!.input.at(-1).output).week_before).toBe('You did 4 of 4 sessions and ran 21 of 21 km.')
  })

  test('adjust_week keeps the first values, so that the next review knows the plan', async () => {
    const { approval } = await propose(adjustment([shorter]))
    await approve(approval!.id)
    const again = await propose(adjustment([{ ...shorter, distance_km: 6 }]))
    await approve(again.approval!.id)
    setSystemTime(new Date('2026-03-16T09:00:00Z'))
    await insert('workout', { type: 'run', date: '2026-03-10', distance_km: 5 })
    await insert('workout', { type: 'run', date: '2026-03-15', distance_km: 6 })
    expect((await getReview()).changes.map((c) => c.reason).join()).toContain('had 24 km')
  })

  test('an approval of an old state does not run', async () => {
    const { approval } = await propose(adjustment([shorter]))
    await sql`UPDATE skill_data SET data = jsonb_set(data, '{schedule,1,sessions,3,distance_km}', '14') WHERE id = ${planId}`
    expect((await approve(approval!.id)).body.approval.status).toBe('failed')
    expect((await nextWeek())[3].distance_km).toBe(14)
  })

  test('a bad call asks for no approval, changes nothing, and tells the model why', async () => {
    setSystemTime(new Date('2026-03-11T09:00:00Z')) // Wednesday of week 2
    await insert('workout', { type: 'run', date: '2026-03-12', distance_km: 7 })
    await sql`UPDATE skill_data SET data = jsonb_set(data, '{schedule,1,sessions,3,description}', '"Long run: 10 km easy, 2 km fast"') WHERE id = ${planId}`
    const original = await stored()
    const bad: [object, string][] = [
      [adjustment([{ ...shorter, session_id: '1-3' }], { week: 1 }), 'in the past'],
      [adjustment([{ session_id: '2-0', from_day: 'Tuesday', distance_km: 4 }]), 'in the past'],
      [adjustment([skip]), 'already done'],
      [adjustment([{ ...skip, from_day: 'Monday' }]), '2-1 Thursday run'],
      [adjustment([shorter]), 'has numbers'],
      [adjustment([{ ...shorter, description: 'Easy 10 km' }]), 'does not agree'],
      [adjustment([{ ...shorter, duration_min: 45, description: 'Easy run for an hour' }]), 'does not agree'],
      [adjustment([{ session_id: '2-3', from_day: 'Sunday', distance_km: 12 }]), 'no effect'],
    ]
    for (const [args, reason] of bad) {
      const { approval, output } = await propose(args)
      expect(approval).toBeNull()
      expect(output).toContain(reason)
    }
    expect(await stored()).toEqual(original)
  })
})
