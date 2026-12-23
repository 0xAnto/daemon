import type { DashboardData } from '@/components/registry/dynamic-renderer'
import { addDays, dayKey, parseDate, plural, workoutDate } from '@/lib/format'
import type { LiftHistory, PlanView, WorkoutRecord } from '@/types'

const TREND_DAYS = 28
/** The workouts endpoint returns this many rows. Older rows can exist when the list is full. */
const PAGE_SIZE = 100

const sum = (workouts: WorkoutRecord[], field: 'duration_min' | 'distance_km') =>
  workouts.reduce((total, w) => total + (Number(w.data[field]) || 0), 0)

export function buildDashboardData(
  workouts: WorkoutRecord[] | undefined,
  plan: PlanView | null | undefined,
  lifts: LiftHistory[] | undefined,
): DashboardData {
  return {
    ...(workouts && workoutData(workouts)),
    today_session: { plan },
    training_plan_view: { plan },
    strength_progress: { lifts },
  }
}

/** One point for each workout that has this field, oldest first. */
const history = (newestFirst: WorkoutRecord[], field: 'duration_min' | 'distance_km') =>
  newestFirst
    .filter((w) => w.data[field])
    .map((w) => ({ date: workoutDate(w), value: Number(w.data[field]) }))
    .reverse()

function workoutData(workouts: WorkoutRecord[]): DashboardData {
  const today = new Date()
  const dayOf = (w: WorkoutRecord) => dayKey(parseDate(workoutDate(w)))
  const sorted = [...workouts].sort((a, b) => dayOf(b).localeCompare(dayOf(a)) || b.createdAt.localeCompare(a.createdAt))
  const isFull = workouts.length >= PAGE_SIZE
  const oldest = sorted.length > 0 ? dayOf(sorted[sorted.length - 1]) : ''

  const since = dayKey(addDays(today, -6))
  const before = dayKey(addDays(today, -13))
  const week = sorted.filter((w) => dayOf(w) >= since)
  const lastWeek = sorted.filter((w) => dayOf(w) >= before && dayOf(w) < since)
  const subtitle = isFull && oldest >= before ? 'Last 7 days' : `Last 7 days. ${plural(lastWeek.length, 'workout')} in the 7 days before.`

  const trendStart = dayKey(addDays(today, 1 - TREND_DAYS))
  const minutes = new Map<string, number>()
  for (let i = TREND_DAYS - 1; i >= 0; i--) {
    const day = dayKey(addDays(today, -i))
    if (!isFull || day >= oldest) minutes.set(day, 0)
  }
  const inTrend = sorted.filter((w) => dayOf(w) >= trendStart)
  for (const workout of inTrend) {
    const day = dayOf(workout)
    minutes.set(day, (minutes.get(day) ?? 0) + (Number(workout.data.duration_min) || 0))
  }
  const untimed = inTrend.filter((w) => !w.data.duration_min).length

  return {
    workouts_week: { value: week.length, subtitle },
    total_distance: { value: sum(week, 'distance_km'), subtitle: 'Last 7 days' },
    total_duration: { value: sum(week, 'duration_min'), subtitle: 'Last 7 days' },
    progress: {
      data: inTrend.length === 0 ? [] : [...minutes].map(([date, duration_minutes]) => ({ date, duration_minutes })),
      description: `Active minutes for each day, last 4 weeks.${untimed ? ` ${plural(untimed, 'workout')} without a duration.` : ''}`,
    },
    workout_log: { workouts: sorted },
    progress_chart: {
      metrics: [
        { label: 'Distance', unit: 'km', data: history(sorted, 'distance_km') },
        { label: 'Active time', unit: 'min', data: history(sorted, 'duration_min') },
      ],
    },
  }
}
