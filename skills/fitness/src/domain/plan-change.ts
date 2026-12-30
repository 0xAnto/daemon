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

/** The time for a new distance. It is rounded up, so that the pace never becomes faster. */
export const minutesFor = (v: SessionValues, km: number) => Math.ceil(((v.durationMin! * km) / v.distanceKm!) / 5 - 1e-9) * 5

/** "2 - 45 min" after a zone is not a range of zones. */
const EFFORT_NUMBERS =
  /\b(?:zone|z|rpe|rir)\s*\d+(?:\s*(?:-|–|to)\s*(?:10|\d)\b(?!\s*(?:x|×|km|k\b|m\b|min|h\b|hour|mile|lap|block|repeat|interval)))?|\b(?:\d+\s*(?:-|–|to)\s*)?\d+\s*%/gi
const UNIT_WORDS = /\b(?:km|kilomet(?:re|er)s?|miles?|min(?:ute)?s?|hours?|hrs?|laps?|(?:half[\s-])?marathon(?![\s-]*(?:pace|effort|training|goal|plan)))\b/i
const COUNT_WORDS =
  /\b(?:two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty|thirty|forty|fifty|sixty|ninety)\b/i

/** True if the text gives distances, times, or repeats, so that it is wrong after a change of the distance. */
export const hasAmounts = (description: string): boolean => {
  const text = description.replace(EFFORT_NUMBERS, '')
  return /\d/.test(text) || UNIT_WORDS.test(text) || COUNT_WORDS.test(text)
}

const WORD_NUMBERS: Record<string, number> = {
  'half an': 0.5, 'half a': 0.5, an: 1, a: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, ninety: 90,
}
const UNITS = {
  km: { 'km|kilomet(?:re|er)s?|k': 1, 'miles?': 1.609 },
  min: { 'min(?:ute)?s?': 1, 'hours?|hrs?|h': 60 },
}

/** True if a part of the session in the text is longer than the session. */
function exceeds(description: string, unit: 'km' | 'min', total: number): boolean {
  return Object.entries(UNITS[unit]).some(([name, size]) => {
    const amounts = description.matchAll(
      new RegExp(`(\\d+(?:[.,]\\d+)?|\\b(?:${Object.keys(WORD_NUMBERS).join('|')}))[\\s-]*(?:${name})\\b(?![\\s-]*(?:/|per|race|pace|effort|goal|plan))`, 'gi'),
    )
    // The rounding of miles is not a contradiction.
    return [...amounts].some(([, n]) => (WORD_NUMBERS[n.toLowerCase()] ?? Number(n.replace(',', '.'))) * size > total * 1.02)
  })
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

/**
 * The plan data after adjust_week. `adjusted` keeps the first values of each session,
 * so that the next review can compare the week with the plan before the change.
 */
export function applyAdjustment(data: Record<string, any>, changes: PlanChange[]): Record<string, any> {
  const next = applyChanges(data, changes.map((c) => ({ sessionId: c.sessionId, values: c.after })))
  return { ...next, adjusted: { ...Object.fromEntries(changes.map((c) => [c.sessionId, c.before])), ...data.adjusted } }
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
    if (change.distance_km && !change.duration_min) durationMin = minutesFor(before, change.distance_km)
    if (change.duration_min && !change.distance_km) {
      distanceKm = Math.floor((before.distanceKm * change.duration_min * 2) / before.durationMin + 1e-9) / 2 || undefined
    }
  }

  const EFFORTS = ['easy', 'moderate', 'hard']
  const harder = EFFORTS.indexOf(intensity ?? '') > EFFORTS.indexOf(before.intensity ?? '')
  const faster =
    !newType && before.distanceKm && before.durationMin && distanceKm && durationMin &&
    durationMin / distanceKm < (before.durationMin / before.distanceKm) * 0.99
  if (faster && !harder) return 'These values ask for a faster pace than before. Give a longer time or a shorter distance.'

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
