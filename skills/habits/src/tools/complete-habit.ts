import type { ToolDefinition } from '@daemon/shared'
import { getDb } from '@daemon/db'
import { skillData } from '@daemon/db'
import { sql } from 'drizzle-orm'

export const completeHabit: ToolDefinition = {
  name: 'complete_habit',
  description: 'Mark a habit as completed for today. Use list_habits first to get the habit ID.',
  parameters: {
    type: 'object',
    properties: {
      habit_id: {
        type: 'string',
        description: 'The ID of the habit to complete',
      },
    },
    required: ['habit_id'],
  },
  skillId: 'habits',
  riskLevel: 'safe',
  execute: async (params: unknown, ctx) => {
    const input = params as Record<string, unknown>
    const db = getDb()
    const today = new Date().toISOString().slice(0, 10)

    // Check if already completed
    const existing = await db.execute(sql`
      SELECT id FROM skill_data
      WHERE user_id = ${ctx.userId}
        AND skill_id = 'habits'
        AND entity_type = 'habit_completion'
        AND data->>'habit_id' = ${input.habit_id as string}
        AND data->>'date' = ${today}
      LIMIT 1
    `)

    const rows = existing as unknown as Record<string, unknown>[]
    if (rows.length > 0) {
      return { success: true, message: 'Habit already completed today' }
    }

    await db.insert(skillData).values({
      userId: ctx.userId,
      skillId: 'habits',
      entityType: 'habit_completion',
      data: {
        habit_id: input.habit_id,
        date: today,
      },
    })

    return {
      success: true,
      message: `Habit completed for ${today}`,
    }
  },
}
