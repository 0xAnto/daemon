import type { ToolDefinition } from '@daemon/shared'
import { workoutLine } from '../context'
import { activePlan, loadPlans, loadWorkouts } from '../data'
import { addDays, dateIn } from '../domain/dates'
import { planStatus } from '../domain/plan'
import { liftHistories } from '../domain/strength'
import { WORKOUT_TYPES, formatPace, type Workout } from '../domain/workout'

const MAX_SPLITS = 21

/** For example "2026-03-02: 6:00 (140), 5:50 (146)". */
function splitLine({ date, splits = [] }: Workout): string {
  const items = splits
    .slice(0, MAX_SPLITS)
    .map(({ km, sec, hr }) => `${km < 1 ? `${km} km at ` : ''}${formatPace(sec / 60, km)}${hr ? ` (${hr})` : ''}`)
  return `${date}: ${items.join(', ')}${splits.length > MAX_SPLITS ? ', …' : ''}`
}

export const getProgress: ToolDefinition = {
  name: 'get_progress',
  description:
    'Get the user\'s workout history, totals, per-lift history and best sets, the km splits of the newest runs, and planned versus completed sessions. Call this when the user asks about their fitness progress, history, or stats.',
  parameters: {
    type: 'object',
    properties: {
      workout_type: {
        type: 'string',
        enum: [...WORKOUT_TYPES, 'all'],
        description: 'Filter by workout type, or "all" for everything',
        default: 'all',
      },
      days: {
        type: 'number',
        minimum: 1,
        maximum: 365,
        description: 'Number of days to look back',
        default: 30,
      },
    },
    required: [],
  },
  skillId: 'fitness',
  execute: async (params: unknown, ctx) => {
    const input = (params ?? {}) as { days?: number; workout_type?: string }
    const days = input.days ?? 30
    const type = input.workout_type ?? 'all'

    const [all, plans] = await Promise.all([loadWorkouts(ctx.userId, ctx.timezone), loadPlans(ctx.userId)])
    const today = dateIn(ctx.timezone)
    const since = addDays(today, 1 - Math.floor(days))
    const ofType = all.filter((w) => type === 'all' || w.type === type)
    const inWindow = ofType.filter((w) => w.date >= since)

    const totalMinutes = inWindow.reduce((sum, w) => sum + (Number(w.duration_min) || 0), 0)
    const totalDistance = inWindow.reduce((sum, w) => sum + (Number(w.distance_km) || 0), 0)
    const timed = inWindow.filter((w) => w.duration_min).length

    const lifts = liftHistories(ofType)
      .map((lift) => ({ ...lift, history: lift.history.filter((h) => h.date >= since).slice(-6) }))
      .filter((lift) => lift.history.length > 0)
      .slice(0, 8)

    const runs = inWindow.filter((w) => w.type === 'run' && w.splits?.length).slice(0, 2)
    const row = activePlan(plans)
    const plan = row ? planStatus(row, all, today, ctx.timezone) : null

    return {
      period_days: days,
      workout_type: type,
      workouts: inWindow.slice(0, 10).map(workoutLine),
      stats: {
        total_workouts: inWindow.length,
        total_minutes: totalMinutes,
        total_distance_km: Math.round(totalDistance * 10) / 10,
        avg_duration_min: timed > 0 ? Math.round(totalMinutes / timed) : 0,
      },
      lifts,
      ...(runs.length > 0 && { pace_and_hr_per_km: runs.map(splitLine) }),
      plan: plan && {
        name: plan.name,
        current_week: plan.currentWeek,
        weeks: plan.weeks,
        sessions_done_since_start: plan.completed,
        sessions_due_since_start: plan.planned,
      },
    }
  },
}
