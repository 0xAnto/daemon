import type { ComponentNode, LayoutNode, UISchema } from '@/types'

/** The agent refers to these component ids in the update_ui tool. */
export const defaultLayout: UISchema = {
  version: '1.0',
  mode: 'fitness',
  layout: {
    type: 'stack',
    children: [
      { id: 'today', component: 'today_session', props: { title: 'Today' } },
      {
        type: 'grid',
        props: { columns: 3 },
        children: [
          { id: 'workouts_week', component: 'metric_card', props: { title: 'Workouts', icon: 'activity' } },
          { id: 'total_distance', component: 'metric_card', props: { title: 'Distance', icon: 'map-pin', format: 'distance' } },
          { id: 'total_duration', component: 'metric_card', props: { title: 'Active time', icon: 'clock', format: 'duration' } },
        ],
      },
      {
        type: 'row',
        children: [
          {
            id: 'progress',
            component: 'bar_chart',
            props: { title: 'Activity trend', x_axis: 'date', y_axis: 'duration_minutes', unit: 'min' },
          },
          { id: 'recent_workouts', component: 'workout_log', props: { title: 'Recent workouts', max_items: 5 } },
        ],
      },
      { id: 'strength', component: 'strength_progress', props: { title: 'Strength' } },
    ],
  },
}

const componentsOf = (node: LayoutNode | ComponentNode): ComponentNode[] =>
  'children' in node ? node.children.flatMap(componentsOf) : [node]

const defaultComponents = componentsOf(defaultLayout.layout)

/** The agent moves a default component without its icon, unit, and axes. */
export function defaultProps({ id, component }: ComponentNode): ComponentNode['props'] {
  return defaultComponents.find((c) => c.id === id && c.component === component)?.props
}
