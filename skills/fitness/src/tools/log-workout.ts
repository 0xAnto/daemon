import type { ToolDefinition } from '@daemon/shared'
import { getSql } from '@daemon/db'

/** The one list of workout types. get_progress filters on the same list. */
export const WORKOUT_TYPES = ['run', 'walk', 'cycling', 'swim', 'strength', 'yoga', 'hiit', 'other']

export const logWorkout: ToolDefinition = {
  name: 'log_workout',
  description: 'Log a completed workout session. Call this when the user reports they did exercise.',
  parameters: {
    type: 'object',
    properties: {
      type: {
        type: 'string',
        enum: WORKOUT_TYPES,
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
        maximum: 1000,
        description: 'Distance in kilometers (for cardio)',
      },
      exercises: {
        type: 'array',
        items: { type: 'string' },
        description: 'List of exercises performed (for strength/other)',
      },
      notes: {
        type: 'string',
        maxLength: 1000,
        description: 'Additional notes about the workout',
      },
      date: {
        type: 'string',
        description: 'Date the workout happened, as YYYY-MM-DD. Omit for today; set it for a past/backdated workout (e.g. "yesterday", "last Monday").',
      },
    },
    required: ['type', 'duration_min'],
  },
  skillId: 'fitness',
  riskLevel: 'safe',
  execute: async (params: unknown, ctx) => {
    const input = params as Record<string, unknown>
    const sql = getSql()

    const dateStr = typeof input.date === 'string' ? input.date.trim() : null
    if (dateStr && !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      return { success: false, message: `Invalid date "${dateStr}". Use YYYY-MM-DD format.` }
    }
    // Backdated workouts land at noon that day; "today" keeps the real time so it reads "just now".
    const createdAt = dateStr ? `${dateStr}T12:00:00Z` : new Date().toISOString()

    const workoutData: Record<string, unknown> = {
      type: input.type,
      duration_min: input.duration_min,
      distance_km: input.distance_km,
      exercises: input.exercises,
      notes: input.notes,
      date: dateStr ?? new Date().toISOString().split('T')[0],
    }

    if (input.distance_km && input.duration_min) {
      const paceDecimal = (input.duration_min as number) / (input.distance_km as number)
      const paceMin = Math.floor(paceDecimal)
      const paceSec = Math.round((paceDecimal - paceMin) * 60)
      workoutData.pace_per_km = `${paceMin}:${String(paceSec).padStart(2, '0')}`
    }

    const [row] = await sql`
      INSERT INTO skill_data (user_id, skill_id, entity_type, data, created_at)
      VALUES (${ctx.userId}, 'fitness', 'workout', ${sql.json(workoutData as Record<string, any>)}, ${createdAt}::timestamptz)
      RETURNING id
    `

    return {
      success: true,
      workout_id: row.id,
      message: `Logged ${input.type} workout (${input.duration_min} min${input.distance_km ? `, ${input.distance_km}km` : ''})${dateStr ? ` on ${dateStr}` : ''}`,
    }
  },
}
