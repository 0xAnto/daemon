import { isDeepStrictEqual } from 'node:util'
import type { ToolDefinition } from '@daemon/shared'
import { getSql } from '@daemon/db'
import { workoutLine } from '../context'
import { loadWorkouts } from '../data'
import { dateIn, isValidDate } from '../domain/dates'
import { sessionType } from '../domain/plan'
import { normalizeExercise, personalRecords } from '../domain/strength'
import { CARDIO_TYPES, WORKOUT_TYPES, formatPace, isSameEffort, type Exercise, type Workout } from '../domain/workout'

export { WORKOUT_TYPES }

/** The content of a workout without its notes: the model writes them in different words each time. */
const content = ({ date, type, duration_min, distance_km, exercises }: Omit<Workout, 'id'>) => ({
  date,
  type,
  duration_min: duration_min ?? null,
  distance_km: distance_km ?? null,
  exercises: exercises ?? [],
})

export const logWorkout: ToolDefinition = {
  name: 'log_workout',
  description:
    'Log a completed workout session. Call this when the user reports they did exercise. For strength work, give each exercise with its sets. A run, walk, cycling or swim needs duration_min or distance_km. The result lists new personal_records.',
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
        description: 'Duration in minutes. Omit if the user did not say it.',
      },
      distance_km: {
        type: 'number',
        minimum: 0,
        maximum: 1000,
        description: 'Distance in kilometers (for cardio)',
      },
      exercises: {
        type: 'array',
        description: 'Exercises with their sets. "bench 3x5 at 80 kg" is one exercise with three sets.',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string', minLength: 1, maxLength: 80 },
            sets: {
              type: 'array',
              minItems: 1,
              items: {
                type: 'object',
                properties: {
                  reps: { type: 'integer', minimum: 1, maximum: 1000 },
                  weight_kg: {
                    type: 'number',
                    minimum: 0,
                    maximum: 1000,
                    description: 'Load on the bar, or added load for a bodyweight exercise. Omit for body weight only.',
                  },
                },
                required: ['reps'],
              },
            },
          },
          required: ['name', 'sets'],
        },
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
      repeated: {
        type: 'boolean',
        description: 'True only if the user says that they did the same workout two times on that day.',
      },
    },
    required: ['type'],
  },
  skillId: 'fitness',
  execute: async (params: unknown, ctx) => {
    const input = params as Partial<Omit<Workout, 'exercises'>> & { exercises?: Exercise[]; repeated?: boolean }
    const type = input.type as string
    const sql = getSql()

    const givenDate = input.date?.trim()
    if (givenDate && !isValidDate(givenDate)) {
      return { success: false, message: `Invalid date "${givenDate}". Use a real date in YYYY-MM-DD format.` }
    }
    if (givenDate && givenDate > dateIn(ctx.timezone)) {
      return { success: false, message: `${givenDate} is in the future. Log a workout after it is done.` }
    }
    if (CARDIO_TYPES.includes(type) && !input.duration_min && !input.distance_km) {
      return { success: false, message: `A ${type} workout needs a duration or a distance.` }
    }

    const data = {
      type,
      duration_min: input.duration_min,
      distance_km: input.distance_km,
      pace_per_km:
        input.duration_min && input.distance_km ? formatPace(input.duration_min, input.distance_km) : undefined,
      exercises: input.exercises?.map((e) => ({ name: normalizeExercise(e.name), sets: e.sets })),
      notes: input.notes,
      date: givenDate || dateIn(ctx.timezone),
    }
    // A backdated workout lands at noon of that day. Today keeps the real time.
    const createdAt = givenDate ? `${givenDate}T12:00:00Z` : new Date().toISOString()

    const previous = await loadWorkouts(ctx.userId, ctx.timezone)
    // A retry of a stopped turn can send the same workout again.
    if (!input.repeated && previous.some((workout) => isDeepStrictEqual(content(workout), content(data)))) {
      return {
        success: true,
        message: `This ${type} workout on ${data.date} is already in the log. It was not added again.`,
      }
    }
    const imported = previous.find(
      (w) => w.started_at && sessionType(w.type) === type && w.date === data.date && (isSameEffort(w, data) ?? true),
    )
    if (!input.repeated && !data.exercises?.length && imported) {
      return {
        success: true,
        message: `This ${type} workout on ${data.date} is already in the log from a file: ${workoutLine(imported)}. It was not added again. If the user can mean a second workout, ask them.`,
      }
    }
    const [row] = await sql`
      INSERT INTO skill_data (user_id, skill_id, entity_type, data, created_at)
      VALUES (${ctx.userId}, 'fitness', 'workout', ${sql.json(data as Record<string, any>)}, ${createdAt}::timestamptz)
      RETURNING id
    `

    const details = [
      data.duration_min ? `${data.duration_min} min` : null,
      data.distance_km ? `${data.distance_km} km` : null,
      data.exercises?.length ? data.exercises.map((e) => e.name).join(', ') : null,
    ].filter(Boolean)

    return {
      success: true,
      workout_id: row.id,
      message: `Logged ${type} workout on ${data.date}${details.length ? ` (${details.join('; ')})` : ''}.`,
      personal_records: personalRecords(previous, { ...data, id: row.id }),
    }
  },
}
