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
