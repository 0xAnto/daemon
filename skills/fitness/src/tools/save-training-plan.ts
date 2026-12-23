import type { ToolDefinition } from '@daemon/shared'
import { getSql, type Sql } from '@daemon/db'
import { activePlan, loadPlans } from '../data'
import { dateIn } from '../domain/dates'
import { SESSION_TYPES, buildPlan, planInputError } from '../domain/plan'

export const saveTrainingPlan: ToolDefinition = {
  name: 'save_training_plan',
  description:
    'Save a training plan and make it the active plan. If another plan is active, the app asks the user for approval before the plan is saved.',
  parameters: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        description: 'Short name for the plan (e.g. "5K Training Plan", "Strength Building Program")',
      },
      goal: {
        type: 'string',
        description: 'The goal this plan is designed to achieve',
      },
      weeks: {
        type: 'number',
        minimum: 1,
        maximum: 52,
        description: 'Duration of the plan in weeks',
      },
      sessions_per_week: {
        type: 'number',
        minimum: 1,
        maximum: 14,
        description: 'Target number of workout sessions per week',
      },
      start_date: {
        type: 'string',
        description: 'First day of the plan, as YYYY-MM-DD. Omit for today, or for next Monday if no session is left this week. Week 1 is the Monday-to-Sunday week of this date.',
      },
      schedule: {
        type: 'array',
        description: 'One object for each week of the plan',
        minItems: 1,
        items: {
          type: 'object',
          properties: {
            week: { type: 'number', description: 'Week number, from 1' },
            focus: { type: 'string', description: 'Focus for this week (e.g. "Base building", "Speed work")' },
            sessions: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  day: { type: 'string', description: 'Day of the week (e.g. "Monday")' },
                  type: { type: 'string', enum: SESSION_TYPES },
                  description: { type: 'string', description: 'What to do in this session' },
                  duration_min: { type: 'number', description: 'Target duration in minutes' },
                  distance_km: { type: 'number', description: 'Target distance in km (for cardio)' },
                  intensity: { type: 'string', enum: ['easy', 'moderate', 'hard', 'rest'], description: 'Intensity level' },
                },
                required: ['day', 'type', 'description'],
              },
            },
          },
          required: ['week', 'focus', 'sessions'],
        },
      },
      notes: {
        type: 'string',
        description: 'Additional notes or instructions for the plan',
      },
    },
    required: ['name', 'goal', 'weeks', 'sessions_per_week', 'schedule'],
  },
  skillId: 'fitness',
  requiresApproval: async (params: unknown, ctx) => {
    const input = params as Record<string, any>
    if (planInputError(input)) return null
    const current = activePlan(await loadPlans(ctx.userId))
    if (!current) return null
    const { data } = buildPlan(input, dateIn(ctx.timezone))
    return `Replace the active training plan "${current.data.name}" with "${input.name}", which starts on ${data.start_date}.`
  },
  execute: async (params: unknown, ctx) => {
    const input = params as Record<string, any>
    const error = planInputError(input)
    if (error) return { success: false, message: error }

    const { data: planData, skippedDays } = buildPlan(input, dateIn(ctx.timezone))

    const id = await getSql().begin(async (tx) => {
      const sql = tx as unknown as Sql // the postgres types drop the call signature
      await sql`
        UPDATE skill_data
        SET data = jsonb_set(data, '{active}', 'false'), updated_at = now()
        WHERE user_id = ${ctx.userId}
          AND skill_id = 'fitness'
          AND entity_type = 'training_plan'
          AND (data->>'active')::boolean = true
      `
      const [row] = await sql`
        INSERT INTO skill_data (user_id, skill_id, entity_type, data)
        VALUES (${ctx.userId}, 'fitness', 'training_plan', ${sql.json(planData)})
        RETURNING id
      `
      return row.id as string
    })

    return {
      success: true,
      plan_id: id,
      message: `Saved training plan "${input.name}" (${input.weeks} weeks, ${input.sessions_per_week} sessions/week). It starts on ${planData.start_date} and is now the active plan.${
        skippedDays.length ? ` The start is after these days of week 1, so week 1 does not have them: ${skippedDays.join(', ')}.` : ''
      }`,
    }
  },
}
