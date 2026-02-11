import type { ToolDefinition } from '@daemon/shared'
import { getDb } from '@daemon/db'
import { profileMemory } from '@daemon/db'
import { eq, and } from 'drizzle-orm'

export const updateProfile: ToolDefinition = {
  name: 'update_profile',
  description:
    'Store or update a fact about the user (goals, preferences, health data, personal info). Call this whenever the user shares personal information, goals, or preferences that should be remembered.',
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
          'A short identifier for this fact (e.g. "weight_goal", "current_weight", "preferred_workout_time")',
      },
      value: {
        type: 'string',
        description: 'The value to store',
      },
    },
    required: ['category', 'key', 'value'],
  },
  skillId: 'fitness',
  riskLevel: 'safe',
  execute: async (params: unknown, ctx) => {
    const input = params as { category: string; key: string; value: string }
    const db = getDb()

    // Upsert: insert or update on conflict (user_id + category + key)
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
