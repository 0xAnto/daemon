import { DAYS, addDays, dateIn, dayIndex, daysBetween, isValidDate, mondayOf, weekday } from './dates'
import { WORKOUT_TYPES, type Workout } from './workout'

export const SESSION_TYPES = [...WORKOUT_TYPES, 'rest']

export type SessionStatus = 'done' | 'missed' | 'today' | 'upcoming' | 'rest'

export interface PlanSessionStatus {
  /** `${week}-${index in the stored sessions}`. It does not change when the day changes. */
  id: string
  date: string
  day: string
  type: string
  description: string
  durationMin?: number
  distanceKm?: number
  intensity?: string
  status: SessionStatus
  workoutId?: string
}

export interface PlanStatus {
  id: string
  name: string
  goal: string
  weeks: number
  startDate: string
  notes?: string
  /** 1-based. 0 before the start, weeks + 1 after the end. */
  currentWeek: number
  completed: number
  planned: number
  schedule: { week: number; focus: string; sessions: PlanSessionStatus[] }[]
}

export interface PlanRow {
  id: string
  data: Record<string, any>
  createdAt: Date
}

/** Maps old free text ("weights", "gym", "Run") to a session type. */
export function sessionType(text: string): string {
  const t = String(text).trim().toLowerCase()
  if (SESSION_TYPES.includes(t)) return t
  const patterns: [RegExp, string][] = [
    [/\brest\b|\boff\b/, 'rest'],
    [/hiit|circuit/, 'hiit'],
    [/strength|weight|gym|lift|resistance/, 'strength'],
    [/run|jog|tempo|interval/, 'run'],
    [/walk|hik/, 'walk'],
    [/cycl|bik|ride|spin/, 'cycling'],
    [/swim/, 'swim'],
    [/yoga|mobility|stretch/, 'yoga'],
  ]
  return patterns.find(([pattern]) => pattern.test(t))?.[1] ?? 'other'
}

const TYPE_LABELS: Record<string, string> = {
  cycling: 'ride',
  strength: 'strength session',
  yoga: 'yoga session',
  hiit: 'HIIT session',
  other: 'session',
}

/** For example "hard run". */
export function sessionLabel(s: PlanSessionStatus): string {
  const type = TYPE_LABELS[s.type] ?? s.type
  return s.intensity === 'hard' || s.intensity === 'easy' ? `${s.intensity} ${type}` : type
}

/** Two hard strength days can train different muscles, so they do not clash. */
export function hardClash(a: PlanSessionStatus, b: PlanSessionStatus): boolean {
  return a.intensity === 'hard' && b.intensity === 'hard' && !(a.type === 'strength' && b.type === 'strength')
}

const weekNumber = (week: any, position: number): number => Number(week?.week) || position + 1

/** The positions of a session in the stored plan data. */
export function locateSession(
  data: Record<string, any>,
  id: string,
): { week: number; index: number; session: Record<string, any> } | null {
  const weeks: any[] = Array.isArray(data.schedule) ? data.schedule : []
  const week = weeks.findIndex((w, i) => id.startsWith(`${weekNumber(w, i)}-`))
  const index = Number(id.slice(id.indexOf('-') + 1))
  const session = weeks[week]?.sessions?.[index]
  return session ? { week, index, session } : null
}

/** A reason to refuse the input, or null. Checked before the approval card, so the user never approves a bad call. */
export function planInputError(input: Record<string, any>): string | null {
  if (input.start_date && !isValidDate(input.start_date)) {
    return `Invalid start_date "${input.start_date}". Use a real date in YYYY-MM-DD format.`
  }
  for (const week of input.schedule ?? []) {
    for (const session of week.sessions ?? []) {
      if (dayIndex(String(session.day)) < 0) return `Unknown day "${session.day}". Use Monday to Sunday.`
    }
  }
  const weeks: number[] = (input.schedule ?? []).map(weekNumber)
  const repeated = weeks.find((week, i) => weeks.indexOf(week) !== i)
  if (repeated !== undefined) return `Week ${repeated} is in the schedule more than one time.`
  return null
}

/** Today, or the next Monday if no training session of week 1 is left in this week. */
function defaultStart(trainingDays: number[], today: string): string {
  return trainingDays.some((day) => day >= weekday(today)) ? today : addDays(mondayOf(today), 7)
}

/** The plan data that save_training_plan stores. The preview of an approval uses the same function. */
export function buildPlan(input: Record<string, any>, today: string): { data: Record<string, any>; skippedDays: string[] } {
  const firstWeek = input.schedule.find((week: any) => week.week === 1) ?? input.schedule[0]
  const trainingDays: number[] = firstWeek.sessions.filter((s: any) => s.type !== 'rest').map((s: any) => dayIndex(s.day))
  const startDate: string = input.start_date || defaultStart(trainingDays, today)
  return {
    data: {
      name: input.name,
      goal: input.goal,
      weeks: input.weeks,
      sessions_per_week: input.sessions_per_week,
      start_date: startDate,
      schedule: input.schedule.map((week: any) => ({
        ...week,
        sessions: week.sessions.map((s: any) => ({ ...s, day: DAYS[dayIndex(s.day)] })),
      })),
      notes: input.notes,
      created_by_ai: true,
      active: true,
    },
    skippedDays: trainingDays.filter((day) => day < weekday(startDate)).map((day) => DAYS[day]),
  }
}

/** Links a workout to the session that the user marked as done. A day can have two sessions of the same type. */
export const planSessionKey = (planId: string, sessionId: string) => `${planId}:${sessionId}`

export function planStatus(plan: PlanRow, workouts: Workout[], today: string, timezone: string): PlanStatus {
  const data = plan.data
  const startDate: string = data.start_date ?? dateIn(timezone, plan.createdAt)
  const firstMonday = mondayOf(startDate)
  const rawWeeks: any[] = Array.isArray(data.schedule) ? data.schedule : []
  const weeks = Number(data.weeks) || rawWeeks.length

  const unused = [...workouts]
  let completed = 0
  let planned = 0

  const schedule = rawWeeks
    .map((raw, i) => ({ raw, week: weekNumber(raw, i) }))
    .sort((a, b) => a.week - b.week)
    .map(({ raw, week }) => {
      const sessions = ((raw?.sessions ?? []) as any[])
        .map((s, i) => ({ s, id: `${week}-${i}`, index: dayIndex(String(s?.day ?? '')) }))
        .filter(({ index }) => index >= 0)
        .map(({ s, id, index }) => ({ s, id, index, date: addDays(firstMonday, (week - 1) * 7 + index) }))
        .filter(({ date }) => date >= startDate)
        .sort((a, b) => a.index - b.index)
        .map(({ s, id, index, date }): PlanSessionStatus => {
          const type = sessionType(s.type)
          const session = {
            id,
            date,
            day: DAYS[index],
            type,
            description: String(s.description ?? ''),
            durationMin: s.duration_min ?? undefined,
            distanceKm: s.distance_km ?? undefined,
            intensity: s.intensity ?? undefined,
          }
          if (type === 'rest') return { ...session, status: 'rest' }

          const fits = (w: Workout) => w.date === date && sessionType(w.type) === type
          const own = unused.findIndex((w) => fits(w) && w.plan_session === planSessionKey(plan.id, id))
          const match = own >= 0 ? own : unused.findIndex((w) => fits(w) && !w.plan_session?.startsWith(`${plan.id}:`))
          if (match >= 0) {
            const [workout] = unused.splice(match, 1)
            if (date <= today) {
              completed++
              planned++
            }
            return { ...session, status: 'done', workoutId: workout.id }
          }
          if (date < today) planned++
          return { ...session, status: date < today ? 'missed' : date === today ? 'today' : 'upcoming' }
        })
      return { week, focus: String(raw?.focus ?? ''), sessions }
    })

  return {
    id: plan.id,
    name: String(data.name ?? 'Training plan'),
    goal: String(data.goal ?? ''),
    weeks,
    startDate,
    notes: data.notes ?? undefined,
    currentWeek: today < startDate ? 0 : Math.min(Math.floor(daysBetween(firstMonday, today) / 7) + 1, weeks + 1),
    completed,
    planned,
    schedule,
  }
}
