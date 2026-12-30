import { DAYS, addDays, mondayOf } from './dates'
import { planInsights, type PlanInsight } from './insights'
import {
  hardClash,
  locateSession,
  planStatus,
  sessionLabel,
  type PlanRow,
  type PlanSessionStatus,
  type PlanStatus,
} from './plan'
import { exerciseLines, type Split, type Workout } from './workout'

export interface PlanMove {
  day: string
  date: string
  warnings: string[]
  best?: true
}

export interface PlanViewSession extends PlanSessionStatus {
  workout?: {
    id: string
    durationMin?: number
    distanceKm?: number
    pacePerKm?: string
    avgHr?: number
    maxHr?: number
    elevationM?: number
    splits?: Split[]
    exercises: string[]
  }
}

export interface PlanViewWeek {
  week: number
  focus: string
  /** Monday. */
  startDate: string
  sessions: PlanViewSession[]
  load: { sessions: number; done: number; plannedKm: number; doneKm: number; plannedMin: number; doneMin: number }
}

/** The plan for the client. The model gets the smaller PlanStatus. */
export interface PlanView extends PlanStatus {
  today: string
  schedule: PlanViewWeek[]
  moves: Record<string, PlanMove[]>
  insights: PlanInsight[]
}

const sum = <T>(items: T[], value: (item: T) => number | undefined) =>
  Math.round(items.reduce((total, item) => total + (value(item) ?? 0), 0) * 10) / 10

/** `readOnly` is for a plan that the user cannot change here, for example a proposed plan. */
export function planView(
  row: PlanRow,
  workouts: Workout[],
  today: string,
  timezone: string,
  { readOnly = false } = {},
): PlanView {
  const status = planStatus(row, workouts, today, timezone)
  const byId = new Map(workouts.map((w) => [w.id, w]))
  const firstMonday = mondayOf(status.startDate)

  const schedule = status.schedule.map(({ week, focus, sessions: planned }): PlanViewWeek => {
    const sessions = planned.map((s): PlanViewSession => {
      const w = s.workoutId ? byId.get(s.workoutId) : undefined
      if (!w) return s
      return {
        ...s,
        workout: {
          id: w.id,
          durationMin: w.duration_min,
          distanceKm: w.distance_km,
          pacePerKm: w.pace_per_km,
          avgHr: w.avg_hr,
          maxHr: w.max_hr,
          elevationM: w.elevation_m,
          splits: w.splits,
          exercises: exerciseLines(w),
        },
      }
    })
    const training = sessions.filter((s) => s.type !== 'rest')
    return {
      week,
      focus,
      startDate: addDays(firstMonday, (week - 1) * 7),
      sessions,
      load: {
        sessions: training.length,
        done: training.filter((s) => s.status === 'done').length,
        plannedKm: sum(training, (s) => s.distanceKm),
        doneKm: sum(training, (s) => s.workout?.distanceKm),
        plannedMin: sum(training, (s) => s.durationMin),
        doneMin: sum(training, (s) => s.workout?.durationMin),
      },
    }
  })

  const moves = readOnly ? {} : planMoves(row, workouts, today, timezone, status)
  const view = { ...status, today, schedule, moves }
  return { ...view, insights: planInsights(view) }
}

function planMoves(
  row: PlanRow,
  workouts: Workout[],
  today: string,
  timezone: string,
  status: PlanStatus,
): Record<string, PlanMove[]> {
  const training = status.schedule.flatMap((w) => w.sessions).filter((s) => s.type !== 'rest')
  const moves: Record<string, PlanMove[]> = {}

  for (const session of training) {
    if (session.status === 'done') continue
    const monday = mondayOf(session.date)
    const options = DAYS.map((day, i): PlanMove => ({ day, date: addDays(monday, i), warnings: [] })).filter(
      ({ day, date }) =>
        date !== session.date &&
        date >= today &&
        date >= status.startDate &&
        (date !== today || keepsMatches(row, workouts, today, timezone, session, day, status)),
    )
    if (!options.length) continue

    const others = training.filter((s) => s !== session && s.status !== 'missed')
    for (const option of options) option.warnings = moveWarnings(session, option.date, others)
    const distance = (o: PlanMove) => Math.abs(Date.parse(o.date) - Date.parse(session.date))
    const best = options.filter((o) => !o.warnings.length).sort((a, b) => distance(a) - distance(b))[0]
    if (best) best.best = true
    moves[session.id] = options
  }
  return moves
}

function moveWarnings(session: PlanSessionStatus, date: string, others: PlanSessionStatus[]): string[] {
  const warnings = others.filter((s) => s.date === date).map((s) => `Same day as your ${sessionLabel(s)}`)
  for (const s of others) {
    if ((s.date === addDays(date, -1) || s.date === addDays(date, 1)) && hardClash(session, s)) {
      warnings.push(`Next to your ${sessionLabel(s)} on ${s.day}`)
    }
  }
  const monday = mondayOf(date)
  const busy = new Set(others.filter((s) => mondayOf(s.date) === monday).map((s) => s.date))
  const before = new Set(session.status === 'missed' ? busy : [...busy, session.date]).size
  if (before < 7 && busy.add(date).size === 7) warnings.push('No rest day is left in this week')
  return warnings
}

/**
 * Workouts match by date and type, so a session that moves to today can take the workout of another session.
 * A session that is not missed must also not become done, because then the user cannot move it back.
 */
function keepsMatches(
  row: PlanRow,
  workouts: Workout[],
  today: string,
  timezone: string,
  session: PlanSessionStatus,
  day: string,
  before: PlanStatus,
): boolean {
  const at = locateSession(row.data, session.id)
  if (!at) return false
  const data = structuredClone(row.data)
  data.schedule[at.week].sessions[at.index].day = day
  const matches = (status: PlanStatus) =>
    new Map(status.schedule.flatMap((w) => w.sessions).map((s) => [s.id, s.workoutId]))
  const after = matches(planStatus({ ...row, data }, workouts, today, timezone))
  if (session.status !== 'missed' && after.get(session.id)) return false
  return [...matches(before)].every(([id, workoutId]) => id === session.id || after.get(id) === workoutId)
}
