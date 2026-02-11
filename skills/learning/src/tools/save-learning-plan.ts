import type { ToolDefinition } from '@daemon/shared'
import { getDb, skillData } from '@daemon/db'

export const saveLearningPlan: ToolDefinition = {
  name: 'save_learning_plan',
  description:
    'Save a personalized learning plan for the user. IMPORTANT: You MUST call get_learning_plan first to check for existing plans. If the user has an active plan, ask before replacing it. Only call this after confirming with the user. This stores the plan so the user can reference it later and you can follow up on adherence.',
  parameters: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        description: 'Short name for the plan (e.g. "Guitar Basics", "Spanish in 3 Months")',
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
        description: 'Target number of practice sessions per week',
      },
      schedule: {
        type: 'array',
        description: 'Weekly schedule — array of week objects',
        items: {
          type: 'object',
          properties: {
            week: { type: 'number', description: 'Week number' },
            focus: { type: 'string', description: 'Focus for this week (e.g. "Open chords", "Basic vocabulary")' },
            sessions: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  day: { type: 'string', description: 'Day of the week (e.g. "Monday")' },
                  type: { type: 'string', description: 'Session type (e.g. "practice", "theory", "review", "exercise")' },
                  description: { type: 'string', description: 'What to do in this session' },
                  duration_min: { type: 'number', description: 'Target duration in minutes' },
                  intensity: { type: 'string', enum: ['easy', 'moderate', 'hard', 'rest'], description: 'Difficulty level' },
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
  skillId: 'learning',
  riskLevel: 'safe',
  execute: async (params: unknown, ctx) => {
    const input = params as Record<string, unknown>
    const db = getDb()

    const planData: Record<string, unknown> = {
      name: input.name,
      goal: input.goal,
      weeks: input.weeks,
      sessions_per_week: input.sessions_per_week,
      schedule: input.schedule,
      notes: input.notes,
      created_by_ai: true,
      active: true,
    }

    // Deactivate any existing active learning plans
    const { getRawSql } = await import('@daemon/db/src/client')
    const sql = getRawSql()
    await sql`
      UPDATE skill_data
      SET data = jsonb_set(data, '{active}', 'false')
      WHERE user_id = ${ctx.userId}
        AND skill_id = 'learning'
        AND entity_type = 'training_plan'
        AND (data->>'active')::boolean = true
    `

    const [row] = await db
      .insert(skillData)
      .values({
        userId: ctx.userId,
        skillId: 'learning',
        entityType: 'training_plan',
        data: planData,
      })
      .returning({ id: skillData.id })

    return {
      success: true,
      plan_id: row.id,
      message: `Saved learning plan "${input.name}" (${input.weeks} weeks, ${input.sessions_per_week} sessions/week). This is now the active plan.`,
    }
  },
}
