import type { ToolDefinition, UIMutation } from '@daemon/shared'

interface UpdateUiInput {
  action: UIMutation['action']
  schema?: { layout?: { children?: unknown } }
  componentId?: string
  props?: Record<string, unknown>
  mode?: string
}

function toMutation({ action, schema, componentId, props, mode }: UpdateUiInput): UIMutation | string {
  switch (action) {
    case 'set_schema':
      if (!Array.isArray(schema?.layout?.children)) return 'set_schema needs a schema with layout.children.'
      return { action, schema: schema as Record<string, unknown> }
    case 'update_component':
      return componentId && props ? { action, componentId, props } : 'update_component needs componentId and props.'
    case 'remove_component':
      return componentId ? { action, componentId } : 'remove_component needs componentId.'
    case 'set_mode':
      return mode ? { action, mode } : 'set_mode needs mode.'
  }
}

const component = (id: string, name: string, title: string) => ({ id, component: name, props: { title } })

/** The layout that the web client shows first. Keep it equal to `default-layout.ts` in apps/web. */
const DEFAULT_LAYOUT = {
  type: 'stack',
  children: [
    component('today', 'today_session', 'Today'),
    {
      type: 'grid',
      props: { columns: 3 },
      children: [
        component('workouts_week', 'metric_card', 'Workouts'),
        component('total_distance', 'metric_card', 'Distance'),
        component('total_duration', 'metric_card', 'Active time'),
      ],
    },
    {
      type: 'row',
      children: [
        component('progress', 'bar_chart', 'Activity trend'),
        component('recent_workouts', 'workout_log', 'Recent workouts'),
      ],
    },
    component('strength', 'strength_progress', 'Strength'),
  ],
}

export const updateUiTool: ToolDefinition = {
  name: 'update_ui',
  description:
    'Change the widgets on the Progress page (the dashboard) of the user. Use it when the user asks to change, add, or remove a widget. ' +
    'The app fills each component with live data, so do not put data in the props. ' +
    `The default layout is ${JSON.stringify(DEFAULT_LAYOUT)}. ` +
    'Other components: training_plan_view, progress_chart (prop "period": "7d", "30d", or "90d"). ' +
    'To change the order, or to add a component, use set_schema with the full layout.',
  skillId: '_system',
  parameters: {
    type: 'object',
    properties: {
      action: {
        type: 'string',
        enum: ['set_schema', 'update_component', 'remove_component', 'set_mode'],
        description: 'set_schema replaces the full layout. update_component changes the props of one component.',
      },
      schema: {
        type: 'object',
        description: 'Only for set_schema: { "version": "1.0", "mode": "fitness", "layout": { ... } }. A layout has a type (stack, row, grid, tabs, split) and children.',
      },
      componentId: {
        type: 'string',
        description: 'ID of the component to update or remove',
      },
      props: {
        type: 'object',
        description: 'New props to merge into the component (for update_component), for example { "title": "This week" }',
      },
      mode: {
        type: 'string',
        description: 'Dashboard mode to switch to (for set_mode)',
      },
    },
    required: ['action'],
  },
  execute: async (params: unknown) => {
    const mutation = toMutation(params as UpdateUiInput)
    // The runtime sends the mutation to the client.
    return typeof mutation === 'string' ? { success: false, message: mutation } : { _ui_mutation: true, mutation }
  },
}
