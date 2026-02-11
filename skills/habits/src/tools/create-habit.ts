import type { ToolDefinition } from '@daemon/shared'
import { getDb } from '@daemon/db'
import { skillData } from '@daemon/db'

export const createHabit: ToolDefinition = {
  name: 'create_habit',
  description: 'Create a new daily habit to track. Call this when the user wants to start tracking a habit.',
  parameters: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        description: 'The name of the habit (e.g., "Meditate", "Read 30 min", "Exercise")',
      },
      icon: {
        type: 'string',
        description: 'Optional icon name for the habit',
      },
    },
    required: ['name'],
  },
  skillId: 'habits',
  riskLevel: 'safe',
  execute: async (params: unknown, ctx) => {
    const input = params as Record<string, unknown>
    const db = getDb()

    const [row] = await db
      .insert(skillData)
      .values({
        userId: ctx.userId,
        skillId: 'habits',
        entityType: 'habit_definition',
        data: {
          name: input.name,
          icon: input.icon ?? null,
        },
      })
      .returning({ id: skillData.id })

    return {
      success: true,
      habit_id: row.id,
      message: `Created habit: "${input.name}"`,
    }
  },
}
