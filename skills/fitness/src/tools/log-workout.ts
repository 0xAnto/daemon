import type { ToolDefinition } from '@daemon/shared'
import { getSql } from '@daemon/db'

export const logWorkout: ToolDefinition = {
  name: 'log_workout',
  description: 'Log a completed workout session. Call this when the user reports they did exercise.',
  parameters: {
    type: 'object',
    properties: {
      type: {
        type: 'string',
        enum: ['run', 'weights', 'cycling', 'swim', 'other'],
        description: 'The type of workout',
      },
      duration_min: {
        type: 'number',
        minimum: 1,
        maximum: 480,
        description: 'Duration in minutes',
      },
      distance_km: {
        type: 'number',
        minimum: 0,
        description: 'Distance in kilometers (for cardio)',
      },
      exercises: {
        type: 'array',
        items: { type: 'string' },
        description: 'List of exercises performed (for weights/other)',
      },
      notes: {
        type: 'string',
        maxLength: 1000,
        description: 'Additional notes about the workout',
      },
    },
    required: ['type', 'duration_min'],
  },
  skillId: 'fitness',
  riskLevel: 'safe',
  execute: async (params: unknown, ctx) => {
    const input = params as Record<string, unknown>
    const sql = getSql()

    const workoutData: Record<string, unknown> = {
      type: input.type,
      duration_min: input.duration_min,
      distance_km: input.distance_km,
      exercises: input.exercises,
      notes: input.notes,
      date: new Date().toISOString().split('T')[0],
    }

    if (input.distance_km && input.duration_min) {
      const paceDecimal = (input.duration_min as number) / (input.distance_km as number)
      const paceMin = Math.floor(paceDecimal)
      const paceSec = Math.round((paceDecimal - paceMin) * 60)
      workoutData.pace_per_km = `${paceMin}:${String(paceSec).padStart(2, '0')}`
    }

    const [row] = await sql`
      INSERT INTO skill_data (user_id, skill_id, entity_type, data)
      VALUES (${ctx.userId}, 'fitness', 'workout', ${sql.json(workoutData as Record<string, any>)})
      RETURNING id
    `

    return {
      success: true,
      workout_id: row.id,
      message: `Logged ${input.type} workout (${input.duration_min} min${input.distance_km ? `, ${input.distance_km}km` : ''})`,
    }
  },
}
