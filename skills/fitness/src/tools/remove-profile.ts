import type { ToolDefinition } from '@daemon/shared'
import { getDb } from '@daemon/db'
import { profileMemory } from '@daemon/db'
import { eq, and } from 'drizzle-orm'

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
  skillId: 'fitness',
  riskLevel: 'safe',
  execute: async (params: unknown, ctx) => {
    const input = params as { category: string; key: string }
    const db = getDb()

    const result = await db
      .delete(profileMemory)
      .where(
        and(
          eq(profileMemory.userId, ctx.userId),
          eq(profileMemory.category, input.category),
          eq(profileMemory.key, input.key),
        ),
      )
      .returning({ id: profileMemory.id })

    if (result.length === 0) {
      return {
        success: false,
        message: `No fact found for ${input.category}/${input.key}`,
      }
    }

    return {
      success: true,
      message: `Removed ${input.category}/${input.key}`,
    }
  },
}
