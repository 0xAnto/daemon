import { DAYS, dayIndex } from './dates'
import { locateSession, type PlanSessionStatus } from './plan'
import type { PlanView } from './plan-view'

/** The values of a session that a review or adjust_week can change. */
export interface SessionValues {
  type: string
  description: string
  distanceKm?: number
  durationMin?: number
  intensity?: string
}

export interface PlanChange {
  sessionId: string
  day: string
  date: string
  before: SessionValues
  after: SessionValues
  reason: string
  source?: { name: string; url: string }
}

export interface AdjustInput {
  week: number
  reason: string
  changes: {
    session_id: string
    from_day: string
    type?: string
    description?: string
    distance_km?: number
    duration_min?: number
    intensity?: string
  }[]
}

export const REST: SessionValues = { type: 'rest', description: 'Rest day', intensity: 'rest' }

export const sessionValues = (s: PlanSessionStatus): SessionValues => ({
  type: s.type,
  description: s.description,
  distanceKm: s.distanceKm,
  durationMin: s.durationMin,
  intensity: s.intensity,
})

export const sameValues = (a: SessionValues, b: SessionValues): boolean =>
  a.type === b.type &&
  a.description === b.description &&
  a.distanceKm === b.distanceKm &&
  a.durationMin === b.durationMin &&
  a.intensity === b.intensity

/** For example "run, 8 km, 50 min, hard". */
export const amountLine = (v: SessionValues): string =>
  [v.type, v.distanceKm && `${v.distanceKm} km`, v.durationMin && `${v.durationMin} min`, v.type !== 'rest' && v.intensity]
    .filter(Boolean)
    .join(', ')

export const roundKm = (km: number) => Math.round(km * 2) / 2
export const roundMin = (min: number) => Math.round(min / 5) * 5

const EFFORT_NUMBERS = /\b(?:zone|z|rpe|rir)\s*\d+(?:\s*(?:-|–|to)\s*\d+)?|\b\d+\s*%/gi
const NUMBER_WORDS =
  /\b(?:half|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty|thirty|forty|fifty|sixty|ninety)\b[\s-]+(?:an?\s+)?(?:easy\s+)?(?:km|kilomet|k\b|miles?\b|min|hours?\b|laps?\b|blocks?\b|repeats?\b|intervals?\b)/i

/** True if the text gives distances, times, or repeats, so that it is wrong after a change of the distance. */
export const hasAmounts = (description: string): boolean => {
  const text = description.replace(EFFORT_NUMBERS, '')
  return /\d/.test(text) || NUMBER_WORDS.test(text)
}

/** True if a part of the session in the text is longer than the session. */
function exceeds(description: string, unit: 'km' | 'min', total: number): boolean {
  const amounts = description.matchAll(new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*${unit}\\b(?!\\s*(?:/|per|race|pace|effort|goal))`, 'gi'))
  return [...amounts].some(([, amount]) => Number(amount.replace(',', '.')) > total)
}

/** A copy of the plan data with the new values. The positions of the sessions do not change. */
export function applyChanges(
  data: Record<string, any>,
  changes: { sessionId: string; values: SessionValues }[],
): Record<string, any> {
  const next = structuredClone(data)
  for (const { sessionId, values } of changes) {
    const session = locateSession(next, sessionId)!.session
    for (const [key, value] of Object.entries({
      type: values.type,
      description: values.description,
      distance_km: values.distanceKm,
      duration_min: values.durationMin,
      intensity: values.intensity,
    })) {
      if (value === undefined) delete session[key]
      else session[key] = value
    }
  }
  return next
}

/** Checks an adjust_week call against the plan. The approval card, the preview, and the save use the same result. */
export function weekAdjustment(view: PlanView, input: AdjustInput): { changes: PlanChange[] } | { error: string } {
  const week = view.schedule.find((w) => w.week === input.week)
  if (!week) return { error: `The plan has no week ${input.week}.` }
  if (input.week < view.currentWeek) return { error: `Week ${input.week} is in the past.` }

  const changes: PlanChange[] = []
  const seen = new Set<string>()
  for (const change of input.changes) {
    const id = change.session_id
    const session = week.sessions.find((s) => s.id === id)
    if (!session || dayIndex(change.from_day) !== DAYS.indexOf(session.day)) {
      const list = week.sessions.map((s) => `${s.id} ${s.day} ${s.type}`).join(', ')
      return { error: `Session ${id} is not on ${change.from_day} in week ${week.week}. Sessions: ${list}.` }
    }
    if (seen.has(id)) return { error: `Session ${id} is in the changes more than one time.` }
    seen.add(id)
    if (session.status === 'done') return { error: `The ${session.type} on ${session.day} is already done.` }
    if (session.date < view.today) return { error: `The ${session.type} on ${session.day} is in the past.` }

    const before = sessionValues(session)
    const after = adjustedValues(before, change)
    if (typeof after === 'string') return { error: `${session.day} (${id}): ${after}` }
    if (!sameValues(before, after)) {
      changes.push({ sessionId: id, day: session.day, date: session.date, before, after, reason: input.reason })
    }
  }
  return changes.length ? { changes } : { error: 'These changes have no effect on the plan.' }
}

/** The new values, or the reason to refuse them. */
function adjustedValues(before: SessionValues, change: AdjustInput['changes'][number]): SessionValues | string {
  const type = change.type ?? before.type
  const description = change.description?.trim() || undefined
  if (type === 'rest') return { ...REST, description: description ?? (before.type === 'rest' ? before.description : REST.description) }

  const newType = type !== before.type
  const intensity = change.intensity ?? (newType ? undefined : before.intensity)
  let distanceKm = change.distance_km ?? (newType ? undefined : before.distanceKm)
  let durationMin = change.duration_min ?? (newType ? undefined : before.durationMin)
  // If only one of the two values changes, the other one keeps the same pace.
  if (!newType && before.distanceKm && before.durationMin) {
    if (change.distance_km && !change.duration_min) durationMin = roundMin((before.durationMin * change.distance_km) / before.distanceKm) || 5
    if (change.duration_min && !change.distance_km) distanceKm = roundKm((before.distanceKm * change.duration_min) / before.durationMin) || 0.5
  }

  const newAmount = distanceKm !== before.distanceKm || durationMin !== before.durationMin
  if (!description && (newType || intensity !== before.intensity)) {
    return 'A new type or intensity also needs a new description.'
  }
  if (!description && newAmount && hasAmounts(before.description)) {
    return `The description "${before.description}" has numbers that do not agree with the new values. Also give a new description.`
  }
  const text = description ?? before.description
  if (description && ((distanceKm && exceeds(text, 'km', distanceKm)) || (durationMin && exceeds(text, 'min', durationMin)))) {
    return `The description "${text}" does not agree with ${amountLine({ type, description: text, distanceKm, durationMin })}.`
  }
  return { type, description: text, distanceKm, durationMin, intensity }
}
