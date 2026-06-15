import type { ToolDefinition } from '@daemon/shared'
import { getSql } from '@daemon/db'
import { normalizeKey } from './update-profile'

export const removeProfile: ToolDefinition = {
  name: 'remove_profile',
  description:
    'Remove/delete a stored fact about the user. Use this when the user wants to remove a goal, preference, or any profile fact. This permanently deletes the entry.',
  parameters: {
    type: 'object',
    properties: {
      category: {
        type: 'string',
        enum: ['goals', 'health', 'preferences', 'personal', 'fitness', 'learning'],
        description: 'The category of fact to remove',
      },
      key: {
        type: 'string',
        description:
          'The identifier for the fact to remove (e.g. "weight_goal", "walk_7000_steps_notes")',
      },
    },
    required: ['category', 'key'],
  },
  skillId: '_shared',
  riskLevel: 'safe',
  execute: async (params: unknown, ctx) => {
    const input = params as { category: string; key: string }
    const sql = getSql()
    const key = normalizeKey(input.key)

    const result = await sql`
      DELETE FROM profile_memory
      WHERE user_id = ${ctx.userId}
        AND category = ${input.category}
        AND key = ${key}
      RETURNING id
    `

    if (result.length === 0) {
      return {
        success: false,
        message: `No fact found for ${input.category}/${key}`,
      }
    }

    return {
      success: true,
      message: `Removed ${input.category}/${key}`,
    }
  },
}
