import { addDays, capitalize, dayKey, formatDay, formatMinutes, formatNumber, parseDate, plural } from '@/lib/format'
import type { Day, PlanSession, PlanView, PlanWeek, WeekLoad } from '@/types'

export const DAYS: Day[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

/** The date of each day in the week, Monday first. */
export const weekDates = ({ startDate }: Pick<PlanWeek, 'startDate'>): string[] =>
  DAYS.map((_, i) => dayKey(addDays(parseDate(startDate), i)))

export const trainingSessions = (week: PlanWeek): PlanSession[] => week.sessions.filter((s) => s.status !== 'rest')

export const allSessions = (plan: PlanView): PlanSession[] => plan.schedule.flatMap((w) => w.sessions)

/** The current week. The first week before the start, the last week after the end. */
export function openWeek(plan: PlanView): PlanWeek | undefined {
  return plan.schedule.find((w) => w.week >= plan.currentWeek) ?? plan.schedule.at(-1)
}

export const weekRange = (week: Pick<PlanWeek, 'startDate'>): string => {
  const dates = weekDates(week)
  return `${formatDay(dates[0])} to ${formatDay(dates[6])}`
}

export function weekLabel({ currentWeek, weeks }: PlanView): string {
  if (currentWeek < 1) return 'Not started'
  if (currentWeek > weeks) return 'Finished'
  return `Week ${currentWeek} of ${weeks}`
}

/** The first clause of the description, for a small card. */
export function sessionTitle({ type, description }: Pick<PlanSession, 'type' | 'description'>): string {
  // For strength, the title is the list of exercises without sets and loads.
  const isStrength = type === 'strength'
  const text = isStrength ? description.replace(/\s*(@\s*)?\d[\d.]*\s*([x×]\s*(\d+|max)|kg)\b/gi, '') : description
  const [clause] = text.trim().split(isStrength ? /[;\n(]|[.:!](?=\s|$)/ : /[;,\n(]|[.:!](?=\s|$)| with | at an? | - | – | — /)
  const title = /^warm/i.test(clause) ? '' : clause.trim()
  return title ? title.charAt(0).toUpperCase() + title.slice(1) : capitalize(type)
}

const steps = (description: string, separator: RegExp) =>
  description
    .split(separator)
    .map((part) => part.trim().replace(/^(and|then)\s+/i, '').replace(/[.,;]$/, ''))
    .filter(Boolean)

/** A longer list is plain text, not steps. */
const MAX_STEPS = 12

/** The parts of a description. Null if it has no clear parts. */
export function sessionSteps(text: string): string[] | null {
  // "Intervals: warm up, ...": the name of the session is not a step.
  const description = text.replace(/^[^:.,;\n]{3,40}:\s+/, '')
  let parts = steps(description, /\n+|;|\.\s+|,?\s+then\s+|\s+(?:->|→)\s+/i)
  // A comma separates steps only in a list of exercises, or in a session with a warm-up.
  const sets = description.match(/\d+\s*[x×]\s*(\d|max)/gi) ?? []
  if (parts.length === 1 && (sets.length > 1 || /\bwarm|\bcool/i.test(description))) {
    parts = steps(description, /,(?![^(]*\))\s*|\s+and\s+(?=[^,]*\d)/i)
  }
  return parts.length > 1 && parts.length <= MAX_STEPS ? parts.map((part) => part.charAt(0).toUpperCase() + part.slice(1)) : null
}

export function sessionTargets({ distanceKm, durationMin }: Pick<PlanSession, 'distanceKm' | 'durationMin'>): string {
  return [distanceKm && `${formatNumber(distanceKm)} km`, durationMin && formatMinutes(durationMin)].filter(Boolean).join(' · ')
}

export interface Metric {
  /** For a heading, with the unit. */
  label: string
  unit: string
  planned: (load: WeekLoad) => number
  done: (load: WeekLoad) => number
}

/** Distance, or else minutes if each session has them, or else sessions. */
export function planMetric(plan: PlanView): Metric {
  if (plan.schedule.some((w) => w.load.plannedKm > 0)) {
    return { label: 'Distance (km)', unit: 'km', planned: (l) => l.plannedKm, done: (l) => l.doneKm }
  }
  const sessions = plan.schedule.flatMap(trainingSessions)
  if (sessions.length > 0 && sessions.every((s) => s.durationMin)) {
    return { label: 'Time (min)', unit: 'min', planned: (l) => l.plannedMin, done: (l) => l.doneMin }
  }
  return { label: 'Sessions', unit: 'sessions', planned: (l) => l.sessions, done: (l) => l.done }
}

const CARDIO_TYPES = ['run', 'walk', 'cycling', 'swim']

export const isCardio = ({ type }: PlanSession): boolean => CARDIO_TYPES.includes(type)

/** Cardio sessions that a distance chart does not count. */
export function sessionsWithoutDistance(plan: PlanView): number {
  if (planMetric(plan).unit !== 'km') return 0
  return allSessions(plan).filter((s) => isCardio(s) && !s.distanceKm).length
}

export interface PlanChange {
  text: string
  /** Who made the change. The default is the coach. */
  lead?: string
  /** Null if the plan is gone. */
  week: number | null
  sessionIds: string[]
  /** Set for one moved session. */
  movedFrom?: Day
}

const signature = (s: PlanSession) => JSON.stringify([s.type, s.description, s.durationMin, s.distanceKm, s.intensity])

/** What is different after the coach changed something. Null if nothing is. */
export function planChange(before: PlanView | null, after: PlanView | null): PlanChange | null {
  if (!after) return before && { text: `The plan "${before.name}" is not active any more.`, week: null, sessionIds: [] }

  if (before?.id !== after.id) {
    const week = openWeek(after)
    return {
      text: `New plan: ${after.name}, ${plural(after.weeks, 'week')} from ${formatDay(after.startDate)}.`,
      week: week?.week ?? null,
      sessionIds: week?.sessions.map((s) => s.id) ?? [],
    }
  }

  const old = new Map(allSessions(before).map((s) => [s.id, s]))
  const changes = after.schedule.flatMap(({ week, sessions }) =>
    sessions.flatMap((session) => {
      const from = old.get(session.id)
      const name = sessionTitle(session)
      if (!from) return { session, week, text: `${name} is new on ${session.day}.` }
      if (from.day !== session.day) {
        return { session, week, text: `${name} moved from ${from.day} to ${session.day}.`, movedFrom: from.day }
      }
      if (from.status !== 'done' && session.status === 'done') return { session, week, text: `${name} is done.` }
      return signature(from) === signature(session) ? [] : { session, week, text: `${name} on ${session.day} is different.` }
    }),
  )
  if (changes.length === 0) return null
  const [{ week, text, movedFrom }] = changes as { week: number; text: string; movedFrom?: Day }[]
  return {
    text: changes.length === 1 ? text : `${plural(changes.length, 'session')} changed.`,
    week,
    sessionIds: changes.map((c) => c.session.id),
    movedFrom: changes.length === 1 ? movedFrom : undefined,
  }
}
