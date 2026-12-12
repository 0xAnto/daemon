import type { ToolDefinition } from '@daemon/shared'
import { getSql } from '@daemon/db'
import { WORKOUT_TYPES } from './log-workout'

export const getProgress: ToolDefinition = {
  name: 'get_progress',
  description: 'Get the user\'s recent workout history and progress stats. Call this when the user asks about their fitness progress, history, or stats.',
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
  riskLevel: 'safe',
  execute: async (params: unknown, ctx) => {
    const input = (params ?? {}) as Record<string, unknown>
    const sql = getSql()

    const days = typeof input.days === 'number' ? input.days : 30
    const type = typeof input.workout_type === 'string' ? input.workout_type : 'all'

    // ponytail: caps at 200 rows in the window — ample for one person's history.
    const workouts = await sql`
      SELECT id, data, created_at
      FROM skill_data
      WHERE user_id = ${ctx.userId}
        AND skill_id = 'fitness'
        AND entity_type = 'workout'
        AND created_at >= now() - (${days} || ' days')::interval
        AND (${type} = 'all' OR data->>'type' = ${type})
      ORDER BY created_at DESC
      LIMIT 200
    `

    type WorkoutItem = Record<string, unknown> & { id: string; createdAt: Date }
    const items: WorkoutItem[] = workouts.map((w) => ({
      id: w.id as string,
      ...(w.data as Record<string, unknown>),
      createdAt: w.created_at as Date,
    }))

    const totalWorkouts = items.length
    const totalMinutes = items.reduce((sum, w) => sum + (Number(w.duration_min) || 0), 0)
    const totalDistance = items.reduce((sum, w) => sum + (Number(w.distance_km) || 0), 0)

    return {
      period_days: days,
      workout_type: type,
      workouts: items.slice(0, 10),
      stats: {
        total_workouts: totalWorkouts,
        total_minutes: totalMinutes,
        total_distance_km: Math.round(totalDistance * 10) / 10,
        avg_duration_min: totalWorkouts > 0 ? Math.round(totalMinutes / totalWorkouts) : 0,
      },
    }
  },
}
