import type { ToolDefinition } from '@daemon/shared'
import { getDb, profileMemory, skillData } from '@daemon/db'
import { eq, and, desc } from 'drizzle-orm'

export const getPlan: ToolDefinition = {
  name: 'get_plan',
  description: 'Get the user\'s current fitness plan, goals, and active training plan. Call this when the user asks about their plan, goals, what they should do next, or today\'s workout. ALWAYS call this before save_training_plan to check for existing plans.',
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
  skillId: 'fitness',
  riskLevel: 'safe',
  execute: async (params: unknown, ctx) => {
    const db = getDb()
    const { getRawSql } = await import('@daemon/db/src/client')
    const sql = getRawSql()

    const [facts, recentWorkouts, allPlans, activePlansResult] = await Promise.all([
      db.select().from(profileMemory).where(eq(profileMemory.userId, ctx.userId)),
      db.select()
        .from(skillData)
        .where(
          and(
            eq(skillData.userId, ctx.userId),
            eq(skillData.skillId, 'fitness'),
            eq(skillData.entityType, 'workout'),
          ),
        )
        .orderBy(desc(skillData.createdAt))
        .limit(5),
      db.select()
        .from(skillData)
        .where(
          and(
            eq(skillData.userId, ctx.userId),
            eq(skillData.skillId, 'fitness'),
            eq(skillData.entityType, 'training_plan'),
          ),
        )
        .orderBy(desc(skillData.createdAt))
        .limit(5),
      sql`
        SELECT id, data->>'name' as name, data->>'goal' as goal, data->>'weeks' as weeks
        FROM skill_data
        WHERE user_id = ${ctx.userId}
          AND skill_id = 'fitness'
          AND entity_type = 'training_plan'
          AND (data->>'active')::boolean = true
        ORDER BY created_at DESC
        LIMIT 1
      `,
    ])

    const goals = facts
      .filter((f) => f.category === 'goals')
      .map((g) => ({ key: g.key, value: g.value }))

    const healthFacts = facts
      .filter((f) => f.category === 'health')
      .map((h) => ({ key: h.key, value: h.value }))

    const workoutItems = recentWorkouts.map((w) => ({
      ...(w.data as Record<string, unknown>),
      createdAt: w.createdAt,
    }))

    // Get active training plan if any
    const activePlan = activePlansResult.length > 0
      ? allPlans.find((p) => (p.data as Record<string, unknown>).active)?.data as Record<string, unknown> | null
      : null

    const planNames = allPlans.map((p) => (p.data as Record<string, unknown>).name as string)

    return {
      goals,
      health_context: healthFacts,
      recent_workouts: workoutItems.slice(0, 3),
      active_training_plan: activePlan,
      has_active_plan: activePlansResult.length > 0,
      plan_count: allPlans.length,
      plan_names: planNames,
      suggestion: activePlan
        ? 'The user has an active training plan. Reference it when advising. Do NOT create a new plan unless the user explicitly asks for one — and if they do, ask before replacing the current plan.'
        : 'Based on the user\'s goals and recent activity, suggest an appropriate next workout. Consider creating a structured training plan using save_training_plan.',
    }
  },
}
