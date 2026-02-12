import type { ToolDefinition } from '@daemon/shared'
import { getSql } from '@daemon/db'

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
    const sql = getSql()

    const habitData = {
      name: input.name,
      icon: input.icon ?? null,
    }

    const [row] = await sql`
      INSERT INTO skill_data (user_id, skill_id, entity_type, data)
      VALUES (${ctx.userId}, 'habits', 'habit_definition', ${sql.json(habitData as Record<string, any>)})
      RETURNING id
    `

    return {
      success: true,
      habit_id: row.id,
      message: `Created habit: "${input.name}"`,
    }
  },
}
