import type { ToolDefinition } from '@daemon/shared'

export const updateUiTool: ToolDefinition = {
  name: 'update_ui',
  description: 'Push a UI change to the user\'s dashboard. Use this when the user asks to customize their view, add/remove widgets, or when you want to highlight relevant data. Actions: set_schema (replace entire layout), update_component (change props of a component by id), remove_component (remove a component by id), set_mode (switch dashboard mode).',
  skillId: '_system',
  riskLevel: 'safe',
  parameters: {
    type: 'object',
    properties: {
      action: {
        type: 'string',
        enum: ['set_schema', 'update_component', 'remove_component', 'set_mode'],
        description: 'The mutation action to perform',
      },
      schema: {
        type: 'object',
        description: 'Full UISchema object (only for set_schema action)',
      },
      componentId: {
        type: 'string',
        description: 'ID of the component to update or remove',
      },
      props: {
        type: 'object',
        description: 'New props to merge into the component (for update_component)',
      },
      mode: {
        type: 'string',
        description: 'Dashboard mode to switch to (for set_mode)',
      },
    },
    required: ['action'],
  },
  execute: async (params: unknown) => {
    const p = params as Record<string, unknown>
    // Return a sentinel that the runtime intercepts
    return {
      _ui_mutation: true,
      mutation: {
        action: p.action,
        ...(p.schema ? { schema: p.schema } : {}),
        ...(p.componentId ? { componentId: p.componentId } : {}),
        ...(p.props ? { props: p.props } : {}),
        ...(p.mode ? { mode: p.mode } : {}),
      },
    }
  },
}
