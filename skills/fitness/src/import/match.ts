import { sessionType } from '../domain/plan'
import { isSameEffort, type Workout } from '../domain/workout'
import type { Activity } from './activity'

const SAME_START_MS = 5 * 60_000

/**
 * One activity from two apps does not start at exactly the same time, but the two overlap and have a similar length.
 * A warm-up and the run after it do not. If one is a short part of the other, both stay, so that no data is lost.
 */
function isSameTime(a: { start: string; min: number }, b: { start: string; min: number }): boolean {
  const [first, second] = [a, b].map(({ start, min }) => ({ start: Date.parse(start), min })).sort((x, y) => x.start - y.start)
  const gap = second.start - first.start
  if (!gap) return true
  const isSimilarLength = Math.min(a.min, b.min) >= Math.max(a.min, b.min) / 2
  return gap <= SAME_START_MS && gap < first.min * 60_000 && isSimilarLength
}

export const isSameActivity = (a: Activity, b: Activity) =>
  a.type === b.type && isSameTime({ start: a.startedAt, min: a.durationMin }, { start: b.startedAt, min: b.durationMin })

/** Old rows can have a type such as "weights". */
const hasType = (w: Workout, type: string) => sessionType(w.type) === type

export const isImported = (a: Activity, w: Workout) =>
  hasType(w, a.type) &&
  w.started_at !== undefined &&
  isSameTime({ start: a.startedAt, min: a.durationMin }, { start: w.started_at, min: w.duration_min ?? a.durationMin })

/** The user can have logged this activity in the chat, with approximate values. */
export function isSimilar(a: Activity, w: Workout): boolean {
  if (w.started_at || !hasType(w, a.type) || w.date !== a.date) return false
  return isSameEffort({ distance_km: a.distanceKm, duration_min: a.durationMin }, w) ?? true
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
