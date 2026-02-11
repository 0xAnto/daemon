import type { ToolDefinition } from '@daemon/shared'
import { getDb, skillData } from '@daemon/db'
import { eq, and, desc } from 'drizzle-orm'

export const getProgress: ToolDefinition = {
  name: 'get_progress',
  description: 'Get the user\'s recent workout history and progress stats. Call this when the user asks about their fitness progress, history, or stats.',
  parameters: {
    type: 'object',
    properties: {
      workout_type: {
        type: 'string',
        enum: ['run', 'weights', 'cycling', 'swim', 'other', 'all'],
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
    const db = getDb()

    const workouts = await db
      .select()
      .from(skillData)
      .where(
        and(
          eq(skillData.userId, ctx.userId),
          eq(skillData.skillId, 'fitness'),
          eq(skillData.entityType, 'workout'),
        ),
      )
      .orderBy(desc(skillData.createdAt))
      .limit(20)

    type WorkoutItem = Record<string, unknown> & { id: string; createdAt: Date }
    const items: WorkoutItem[] = workouts.map((w) => ({
      id: w.id,
      ...(w.data as Record<string, unknown>),
      createdAt: w.createdAt,
    }))

    const workoutType = input.workout_type ?? 'all'
    const filtered = workoutType === 'all'
      ? items
      : items.filter((w) => w.type === workoutType)

    const totalWorkouts = filtered.length
    const totalMinutes = filtered.reduce((sum, w) => sum + (Number(w.duration_min) || 0), 0)
    const totalDistance = filtered.reduce((sum, w) => sum + (Number(w.distance_km) || 0), 0)

    return {
      workouts: filtered.slice(0, 10),
      stats: {
        total_workouts: totalWorkouts,
        total_minutes: totalMinutes,
        total_distance_km: Math.round(totalDistance * 10) / 10,
        avg_duration_min: totalWorkouts > 0 ? Math.round(totalMinutes / totalWorkouts) : 0,
      },
    }
  },
}
