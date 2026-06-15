import type { ToolDefinition } from '@daemon/shared'
import { getSql } from '@daemon/db'

export const updateProfile: ToolDefinition = {
  name: 'update_profile',
  description:
    'Store or update a fact about the user (goals, preferences, personal info). Call this whenever the user shares personal information, goals, or preferences that should be remembered long-term.',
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
  skillId: '_shared',
  riskLevel: 'safe',
  execute: async (params: unknown, ctx) => {
    const input = params as { category: string; key: string; value: string }
    const sql = getSql()
    const key = normalizeKey(input.key)

    if (!key) {
      return { success: false, message: 'Invalid key — provide a short identifier like "weight_goal".' }
    }

    await sql`
      INSERT INTO profile_memory (user_id, category, key, value, confidence, source)
      VALUES (${ctx.userId}, ${input.category}, ${key}, ${input.value}, ${1.0}, 'user_stated')
      ON CONFLICT (user_id, category, key) DO UPDATE SET
        value = ${input.value},
        confidence = ${1.0},
        source = 'user_stated',
        updated_at = now()
    `

    return {
      success: true,
      message: `Stored ${input.category}/${key}: ${input.value}`,
    }
  },
}

/** Canonicalize a fact key so "Weight Goal" and "weight_goal" collide on the unique index. */
export function normalizeKey(raw: string): string {
  return String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
}
