import type { ToolDefinition } from '@daemon/shared'
import { getSql } from '@daemon/db'
import { loadPlans } from '../data'

export const deleteTrainingPlan: ToolDefinition = {
  name: 'delete_training_plan',
  description:
    'Delete a training plan by its ID. get_plan gives the IDs. The app asks the user for approval before the plan is deleted.',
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
  requiresApproval: async (params: unknown, ctx) => {
    const { plan_id } = params as { plan_id: string }
    const plan = (await loadPlans(ctx.userId)).find((p) => p.id === plan_id)
    return plan ? `Delete the ${plan.data.active ? 'active ' : ''}training plan "${plan.data.name}".` : null
  },
  execute: async (params: unknown, ctx) => {
    const { plan_id } = params as { plan_id: string }

    // The text comparison makes an ID that is not a UUID a normal "not found".
    const result = await getSql()`
      DELETE FROM skill_data
      WHERE id::text = ${plan_id}
        AND user_id = ${ctx.userId}
        AND entity_type = 'training_plan'
      RETURNING id
    `

    if (result.length === 0) {
      return { success: false, message: `No training plan has the ID "${plan_id}". get_plan gives the IDs.` }
    }
    return { success: true, message: 'Training plan deleted.' }
  },
}
