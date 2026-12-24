import type { Exercise, Workout, WorkoutSet } from './workout'

export interface LiftHistory {
  exercise: string
  best: { e1rmKg?: number; weightKg?: number; reps: number; date: string }
  history: { date: string; e1rmKg?: number; topWeightKg?: number; topReps: number; volumeKg: number }[]
}

export interface PersonalRecord {
  exercise: string
  kind: 'weight' | 'e1rm' | 'reps'
  value: number
  previous: number
  reps: number
  weightKg?: number
}

const ALIASES: Record<string, string[]> = {
  'Bench press': ['bench', 'bench press', 'flat bench', 'flat bench press', 'barbell bench', 'barbell bench press', 'bb bench'],
  'Incline bench press': ['incline bench', 'incline bench press', 'incline press'],
  Squat: ['squat', 'back squat', 'barbell squat', 'barbell back squat'],
  'Front squat': ['front squat'],
  Deadlift: ['deadlift', 'barbell deadlift', 'conventional deadlift'],
  'Romanian deadlift': ['rdl', 'romanian deadlift'],
  'Overhead press': ['ohp', 'overhead press', 'military press', 'standing press'],
  'Barbell row': ['row', 'barbell row', 'bent over row', 'bb row'],
  'Pull-up': ['pull up', 'pullup'],
  'Chin-up': ['chin up', 'chinup'],
  'Push-up': ['push up', 'pushup', 'press up'],
  Dip: ['dip'],
  'Sit-up': ['sit up', 'situp'],
  'Muscle-up': ['muscle up', 'muscleup'],
}

const BY_ALIAS = new Map(Object.entries(ALIASES).flatMap(([name, list]) => list.map((alias) => [alias, name] as const)))

/** The load of these lifts is added to the body weight, so an estimated 1RM has no meaning. */
const BODYWEIGHT = new Set(['Pull-up', 'Chin-up', 'Push-up', 'Dip', 'Sit-up', 'Muscle-up'])

export function normalizeExercise(name: string): string {
  const text = name
    .toLowerCase()
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    // Plural of the movement word: "squats", "curls", "presses".
    .replace(/(squat|deadlift|row|curl|lunge|raise|extension|up|dip|bench)s$/, '$1')
    .replace(/presses$/, 'press')
  return BY_ALIAS.get(text) ?? text.charAt(0).toUpperCase() + text.slice(1)
}

/** Epley estimate. Not reliable above 12 reps. */
export function estimate1rm(weightKg: number, reps: number): number | undefined {
  if (weightKg <= 0 || reps < 1 || reps > 12) return undefined
  if (reps === 1) return weightKg
  return Math.round(weightKg * (1 + reps / 30) * 10) / 10
}

/** Ranks a set. Above 12 reps it uses the estimate for 12, which is a safe lower limit. */
const score = ({ weight_kg = 0, reps }: WorkoutSet) => estimate1rm(weight_kg, Math.min(reps, 12)) ?? 0

function setsByLift(workout: Workout): Map<string, WorkoutSet[]> {
  const lifts = new Map<string, WorkoutSet[]>()
  for (const exercise of workout.exercises ?? []) {
    if (typeof exercise === 'string') continue
    const { name, sets } = exercise as Exercise
    const key = normalizeExercise(name)
    lifts.set(key, [...(lifts.get(key) ?? []), ...sets])
  }
  return lifts
}

interface Marks {
  e1rm: number
  weight: number
  reps: number
}

function marks(lift: string, sets: WorkoutSet[]): Marks {
  return {
    e1rm: BODYWEIGHT.has(lift) ? 0 : Math.max(0, ...sets.map((s) => estimate1rm(s.weight_kg ?? 0, s.reps) ?? 0)),
    weight: Math.max(0, ...sets.map((s) => s.weight_kg ?? 0)),
    reps: Math.max(0, ...sets.map((s) => s.reps)),
  }
}

/** Positive if `a` is the better set. */
function compareSets(lift: string, a: WorkoutSet, b: WorkoutSet): number {
  const weight = (a.weight_kg ?? 0) - (b.weight_kg ?? 0)
  if (BODYWEIGHT.has(lift)) return a.reps - b.reps || weight
  return score(a) - score(b) || weight || a.reps - b.reps
}

/** One entry for each lift, the most recently trained first. */
export function liftHistories(workouts: Workout[]): LiftHistory[] {
  const lifts = new Map<string, Map<string, WorkoutSet[]>>()
  for (const workout of workouts) {
    for (const [lift, sets] of setsByLift(workout)) {
      const dates = lifts.get(lift) ?? new Map<string, WorkoutSet[]>()
      dates.set(workout.date, [...(dates.get(workout.date) ?? []), ...sets])
      lifts.set(lift, dates)
    }
  }

  return [...lifts]
    .map(([lift, dates]) => {
      let best: { set: WorkoutSet; date: string } | undefined
      const history = [...dates]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, sets]) => {
          for (const set of sets) {
            if (!best || compareSets(lift, set, best.set) > 0) best = { set, date }
          }
          const { e1rm, weight } = marks(lift, sets)
          const top = sets.filter((s) => BODYWEIGHT.has(lift) || (s.weight_kg ?? 0) === weight)
          return {
            date,
            e1rmKg: e1rm || undefined,
            topWeightKg: weight || undefined,
            topReps: Math.max(...top.map((s) => s.reps)),
            volumeKg: Math.round(sets.reduce((sum, s) => sum + s.reps * (s.weight_kg ?? 0), 0)),
          }
        })
      const { set, date } = best!
      return {
        exercise: lift,
        best: {
          e1rmKg: BODYWEIGHT.has(lift) ? undefined : estimate1rm(set.weight_kg ?? 0, set.reps),
          weightKg: set.weight_kg || undefined,
          reps: set.reps,
          date,
        },
        history,
      }
    })
    .sort((a, b) => b.history.at(-1)!.date.localeCompare(a.history.at(-1)!.date))
}

/** Records that `logged` sets against all earlier rows. The first entry of a lift is a baseline, not a record. */
export function personalRecords(previous: Workout[], logged: Workout): PersonalRecord[] {
  const earlier = previous.map(setsByLift)
  return [...setsByLift(logged)].flatMap(([lift, sets]) => {
    const oldSets = earlier.flatMap((lifts) => lifts.get(lift) ?? [])
    return oldSets.length === 0 ? [] : (liftRecord(lift, oldSets, sets) ?? [])
  })
}

function liftRecord(lift: string, oldSets: WorkoutSet[], sets: WorkoutSet[]): PersonalRecord | null {
  const before = marks(lift, oldSets)
  const now = marks(lift, sets)
  const record = (kind: PersonalRecord['kind'], value: number, previous: number, set: WorkoutSet) => ({
    exercise: lift,
    kind,
    value,
    previous,
    reps: set.reps,
    weightKg: set.weight_kg,
  })

  if (BODYWEIGHT.has(lift)) {
    const best = sets.reduce((a, b) => (compareSets(lift, b, a) > 0 ? b : a))
    if (now.reps > before.reps) return record('reps', now.reps, before.reps, best)
    const heaviest = topSet(sets, now.weight)
    return now.weight > before.weight ? record('weight', now.weight, before.weight, heaviest) : null
  }

  if (now.weight > before.weight) return record('weight', now.weight, before.weight, topSet(sets, now.weight))
  if (before.e1rm > 0 && now.e1rm > Math.max(...oldSets.map(score))) {
    const best = sets.find((s) => estimate1rm(s.weight_kg ?? 0, s.reps) === now.e1rm)!
    return record('e1rm', now.e1rm, before.e1rm, best)
  }
  // More reps with the heaviest load so far. This also covers sets above 12 reps and lifts without a load.
  if (now.weight < before.weight) return null
  const set = topSet(sets, now.weight)
  const oldReps = topSet(oldSets, now.weight).reps
  return set.reps > oldReps ? record('reps', set.reps, oldReps, set) : null
}

/** The set with the most reps at a load that occurs in `sets`. */
function topSet(sets: WorkoutSet[], weight: number): WorkoutSet {
  return sets.filter((s) => (s.weight_kg ?? 0) === weight).reduce((a, b) => (b.reps > a.reps ? b : a))
}
