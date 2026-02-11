import type { ToolDefinition } from '@daemon/shared'
import { getDb, profileMemory, skillData } from '@daemon/db'
import { eq, and, desc } from 'drizzle-orm'

export const getLearningPlan: ToolDefinition = {
  name: 'get_learning_plan',
  description: 'Get the user\'s current learning plan, goals, and active study plan. Call this when the user asks about their learning plan, goals, what they should practice next, or today\'s session. ALWAYS call this before save_learning_plan to check for existing plans.',
  parameters: {
    type: 'object',
    properties: {
      focus: {
        type: 'string',
        enum: ['today', 'this_week', 'goals'],
        description: 'What aspect of the plan to retrieve',
        default: 'goals',
      },
    },
    required: [],
  },
  skillId: 'learning',
  riskLevel: 'safe',
  execute: async (params: unknown, ctx) => {
    const db = getDb()
    const { getRawSql } = await import('@daemon/db/src/client')
    const sql = getRawSql()

    const [facts, allPlans, activePlansResult] = await Promise.all([
      db.select().from(profileMemory).where(eq(profileMemory.userId, ctx.userId)),
      db.select()
        .from(skillData)
        .where(
          and(
            eq(skillData.userId, ctx.userId),
            eq(skillData.skillId, 'learning'),
            eq(skillData.entityType, 'training_plan'),
          ),
        )
        .orderBy(desc(skillData.createdAt))
        .limit(5),
      sql`
        SELECT id, data->>'name' as name, data->>'goal' as goal, data->>'weeks' as weeks
        FROM skill_data
        WHERE user_id = ${ctx.userId}
          AND skill_id = 'learning'
          AND entity_type = 'training_plan'
          AND (data->>'active')::boolean = true
        ORDER BY created_at DESC
        LIMIT 1
      `,
    ])

    const goals = facts
      .filter((f) => f.category === 'goals')
      .map((g) => ({ key: g.key, value: g.value }))

    // Get active learning plan if any
    const activePlan = activePlansResult.length > 0
      ? allPlans.find((p) => (p.data as Record<string, unknown>).active)?.data as Record<string, unknown> | null
      : null

    const planNames = allPlans.map((p) => (p.data as Record<string, unknown>).name as string)

    return {
      goals,
      active_learning_plan: activePlan,
      has_active_plan: activePlansResult.length > 0,
      plan_count: allPlans.length,
      plan_names: planNames,
      suggestion: activePlan
        ? 'The user has an active learning plan. Reference it when advising. Do NOT create a new plan unless the user explicitly asks for one — and if they do, ask before replacing the current plan.'
        : 'Based on the user\'s goals, suggest an appropriate learning path. Consider creating a structured learning plan using save_learning_plan.',
    }
  },
}
