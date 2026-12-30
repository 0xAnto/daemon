/** The one list of workout types. get_progress filters on the same list. */
export const WORKOUT_TYPES = ['run', 'walk', 'cycling', 'swim', 'strength', 'yoga', 'hiit', 'other']

/** These types need a duration or a distance. */
export const CARDIO_TYPES = ['run', 'walk', 'cycling', 'swim']

export interface WorkoutSet {
  reps: number
  /** Load on the bar, or added load for a bodyweight exercise. */
  weight_kg?: number
}

export interface Exercise {
  name: string
  sets: WorkoutSet[]
}

/** One km of a run. */
export interface Split {
  /** Length. Less than 1 only for the last split. */
  km: number
  sec: number
  hr?: number
}

export interface Workout {
  id: string
  type: string
  date: string
  duration_min?: number
  distance_km?: number
  pace_per_km?: string
  notes?: string
  /** Old rows hold names only. */
  exercises?: (Exercise | string)[]
  /** See `planSessionKey`. */
  plan_session?: string
  /** An import adds the fields below. */
  started_at?: string
  avg_hr?: number
  max_hr?: number
  elevation_m?: number
  splits?: Split[]
  title?: string
  source?: 'import'
  import_id?: string
}

type Effort = Pick<Workout, 'distance_km' | 'duration_min'>

/** True if the distance or the time agrees within 15%, because the user gives approximate values. Undefined if there is nothing to compare. */
export function isSameEffort(measured: Effort, told: Effort): boolean | undefined {
  const pairs = [
    [measured.distance_km, told.distance_km],
    [measured.duration_min, told.duration_min],
  ].filter((pair): pair is [number, number] => Boolean(pair[0] && pair[1]))
  return pairs.length ? pairs.some(([a, b]) => Math.abs(a - b) <= 0.15 * b) : undefined
}

/** Minutes and seconds for each km, for example "6:00". */
export function formatPace(durationMin: number, distanceKm: number): string {
  const seconds = Math.round((durationMin * 60) / distanceKm)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

/** One line for each exercise, for example "Bench press 80 kg 5/5/5". */
export function exerciseLines(w: Workout): string[] {
  return (w.exercises ?? []).map((e) => (typeof e === 'string' ? e : `${e.name} ${formatSets(e.sets)}`))
}

/** "80 kg 5/5/5" or "8/7/6 reps". Consecutive sets with the same load share one entry. */
export function formatSets(sets: WorkoutSet[]): string {
  const groups: { weight?: number; reps: number[] }[] = []
  for (const set of sets) {
    const last = groups.at(-1)
    if (last && last.weight === set.weight_kg) last.reps.push(set.reps)
    else groups.push({ weight: set.weight_kg, reps: [set.reps] })
  }
  return groups
    .map((g) => (g.weight ? `${g.weight} kg ${g.reps.join('/')}` : `${g.reps.join('/')} reps`))
    .join(', ')
}
