import type { ToolDefinition } from '@daemon/shared'
import { getDb, profileMemory } from '@daemon/db'

export const updateProfile: ToolDefinition = {
  name: 'update_profile',
  description:
    'Store or update a fact about the user (goals, preferences, learning data, personal info). Call this whenever the user shares personal information, goals, or preferences that should be remembered.',
  parameters: {
    type: 'object',
    properties: {
      category: {
        type: 'string',
        enum: ['goals', 'health', 'preferences', 'personal', 'fitness', 'learning'],
        description: 'The category of fact to store',
      },
      key: {
        type: 'string',
        description:
          'A short identifier for this fact (e.g. "learning_goal", "skill_level", "preferred_practice_time")',
      },
      value: {
        type: 'string',
        description: 'The value to store',
      },
    },
    required: ['category', 'key', 'value'],
  },
  skillId: 'learning',
  riskLevel: 'safe',
  execute: async (params: unknown, ctx) => {
    const input = params as { category: string; key: string; value: string }
    const db = getDb()

    await db
      .insert(profileMemory)
      .values({
        userId: ctx.userId,
        category: input.category,
        key: input.key,
        value: input.value,
        confidence: 1.0,
        source: 'user_stated',
      })
      .onConflictDoUpdate({
        target: [profileMemory.userId, profileMemory.category, profileMemory.key],
        set: {
          value: input.value,
          confidence: 1.0,
          source: 'user_stated',
          updatedAt: new Date(),
        },
      })

    return {
      success: true,
      message: `Stored ${input.category}/${input.key}: ${input.value}`,
    }
  },
}
