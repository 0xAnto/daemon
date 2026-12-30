import type { Workout } from '../domain/workout'
import type { Activity } from './activity'

const SAME_START_MS = 5 * 60_000

const sameStart = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) <= SAME_START_MS

/** One activity from two apps does not start at exactly the same time. */
export const isSameActivity = (a: Activity, b: Activity) => a.type === b.type && sameStart(a.startedAt, b.startedAt)

export const isImported = (a: Activity, w: Workout) =>
  w.type === a.type && w.started_at !== undefined && sameStart(a.startedAt, w.started_at)

/** The user can have logged this activity in the chat, with approximate values. */
export function isSimilar(a: Activity, w: Workout): boolean {
  if (w.started_at || w.type !== a.type || w.date !== a.date) return false
  const pairs = [
    [a.distanceKm, w.distance_km],
    [a.durationMin, w.duration_min],
  ].filter((pair): pair is [number, number] => Boolean(pair[0] && pair[1]))
  return !pairs.length || pairs.some(([ours, theirs]) => Math.abs(ours - theirs) <= 0.15 * theirs)
}

export function workoutLabel(w: Workout): string {
  return [
    w.type.charAt(0).toUpperCase() + w.type.slice(1),
    w.distance_km ? `${w.distance_km} km` : null,
    w.duration_min ? `${w.duration_min} min` : null,
  ]
    .filter(Boolean)
    .join(', ')
}

/** The stored fields of a workout. */
export function workoutData(a: Activity) {
  return {
    type: a.type,
    date: a.date,
    title: a.title,
    started_at: a.startedAt,
    duration_min: a.durationMin,
    distance_km: a.distanceKm,
    pace_per_km: a.pacePerKm,
    avg_hr: a.avgHr,
    max_hr: a.maxHr,
    elevation_m: a.elevationM,
    splits: a.splits,
  }
}
