import type { ToolDefinition } from '@daemon/shared'
import { getSql } from '@daemon/db'

export const deleteTrainingPlan: ToolDefinition = {
  name: 'delete_training_plan',
  description:
    'Delete a training plan by its ID. Use get_plan first to find the plan ID. Confirm with the user before deleting.',
  parameters: {
    type: 'object',
    properties: {
      plan_id: {
        type: 'string',
        description: 'The ID of the training plan to delete',
      },
    },
    required: ['plan_id'],
  },
  skillId: 'fitness',
  riskLevel: 'safe',
  execute: async (params: unknown, ctx) => {
    const input = params as Record<string, unknown>
    const planId = input.plan_id as string
    const sql = getSql()

    const result = await sql`
      DELETE FROM skill_data
      WHERE id = ${planId}
        AND user_id = ${ctx.userId}
        AND entity_type = 'training_plan'
      RETURNING id
    `

    if (result.length === 0) {
      return {
        success: false,
        message: 'Training plan not found or already deleted.',
      }
    }

    return {
      success: true,
      message: `Training plan deleted successfully.`,
    }
  },
}
