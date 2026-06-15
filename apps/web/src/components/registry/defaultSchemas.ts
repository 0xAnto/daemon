import type { UISchema } from './DynamicRenderer'

// ---------------------------------------------------------------------------
// Fitness Workspace Schema — the OS default. The agent can replace this at
// runtime by emitting a new UISchema via the update_ui tool.
// ---------------------------------------------------------------------------

export const fitnessSchema: UISchema = {
  version: '1.0',
  mode: 'fitness',
  persistent_chat: true,
  layout: {
    type: 'stack',
    children: [
      {
        type: 'row',
        children: [
          {
            id: 'workouts_week',
            component: 'metric_card',
            props: { title: 'Workouts This Week', icon: 'activity', format: 'number', value: 0 },
          },
          {
            id: 'total_distance',
            component: 'metric_card',
            props: { title: 'Distance (km)', icon: 'map-pin', format: 'distance', value: 0 },
          },
          {
            id: 'total_duration',
            component: 'metric_card',
            props: { title: 'Active Minutes', icon: 'clock', format: 'duration', value: 0 },
          },
        ],
      },
      {
        type: 'row',
        children: [
          {
            id: 'progress',
            component: 'line_chart',
            props: { title: 'Activity Trend', x_axis: 'date', y_axis: 'duration_minutes', show_dots: true, data: [] },
          },
          {
            id: 'recent_workouts',
            component: 'workout_log',
            props: { title: 'Recent Workouts', max_items: 5, workouts: [] },
          },
        ],
      },
    ],
  },
}

// ---------------------------------------------------------------------------
// Chat-only schema (no dashboard panels)
// ---------------------------------------------------------------------------

export const chatSchema: UISchema = {
  version: '1.0',
  mode: 'chat',
  persistent_chat: true,
  layout: { type: 'stack', children: [] },
}

const schemaMap: Record<string, UISchema> = {
  fitness: fitnessSchema,
  chat: chatSchema,
}

export function getSchemaByMode(mode: string): UISchema | undefined {
  return schemaMap[mode]
}

export function getAvailableModes(): string[] {
  return Object.keys(schemaMap)
}
