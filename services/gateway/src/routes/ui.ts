import { Hono } from 'hono'
import { getDb, agents } from '@daemon/db'
import { eq } from 'drizzle-orm'
import type { AuthEnv } from '../middleware/auth'

const ui = new Hono<AuthEnv>()

// Get current UI schema based on active skills
ui.get('/v1/ui/schema', async (c) => {
  const userId = c.get('userId')
  const db = getDb()

  const [agent] = await db
    .select()
    .from(agents)
    .where(eq(agents.userId, userId))
    .limit(1)

  const activeSkills = (agent?.activeSkills ?? ['fitness']) as string[]
  const currentMode = agent?.currentMode ?? 'chat'

  // Return a UI schema based on current mode and active skills
  const schema = buildUISchema(currentMode, activeSkills)

  return c.json({ schema, activeSkills, currentMode })
})

// Get available components for active skills
ui.get('/v1/ui/components', async (c) => {
  const components = [
    { name: 'metric_card', skill: 'fitness', description: 'Single metric display' },
    { name: 'line_chart', skill: 'fitness', description: 'Trend line chart' },
    { name: 'checklist', skill: 'fitness', description: 'Interactive checklist' },
    { name: 'workout_log', skill: 'fitness', description: 'Workout history list' },
    { name: 'progress_chart', skill: 'fitness', description: 'Multi-metric progress' },
    { name: 'workout_card', skill: 'fitness', description: 'Single workout detail' },
    { name: 'goal_tracker', skill: 'general', description: 'Goal progress tracker' },
    { name: 'data_table', skill: 'general', description: 'Tabular data display' },
    { name: 'stat_grid', skill: 'general', description: 'Grid of stats' },
    { name: 'activity_feed', skill: 'general', description: 'Activity timeline' },
  ]
  return c.json({ components })
})

function buildUISchema(mode: string, activeSkills: string[]) {
  if (mode === 'fitness' || activeSkills.includes('fitness')) {
    return {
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
                props: { title: 'Workouts This Week', icon: 'activity', format: 'number' },
                data_source: { skill_id: 'fitness', entity_type: 'workout', query: { period: '7d', aggregate: 'count' } },
              },
              {
                id: 'total_distance',
                component: 'metric_card',
                props: { title: 'Distance (km)', icon: 'map-pin', format: 'distance' },
                data_source: { skill_id: 'fitness', entity_type: 'workout', query: { period: '7d', aggregate: 'sum', field: 'distance_km' } },
              },
              {
                id: 'total_duration',
                component: 'metric_card',
                props: { title: 'Active Minutes', icon: 'clock', format: 'duration' },
                data_source: { skill_id: 'fitness', entity_type: 'workout', query: { period: '7d', aggregate: 'sum', field: 'duration_minutes' } },
              },
            ],
          },
          {
            type: 'row',
            children: [
              {
                id: 'progress',
                component: 'line_chart',
                props: { title: 'Activity Trend', x_axis: 'date', y_axis: 'duration_minutes' },
                data_source: { skill_id: 'fitness', entity_type: 'workout', query: { period: '30d', group_by: 'day' } },
              },
              {
                id: 'recent_workouts',
                component: 'workout_log',
                props: { title: 'Recent Workouts', max_items: 5 },
                data_source: { skill_id: 'fitness', entity_type: 'workout', query: { limit: 5, sort: '-logged_at' } },
              },
            ],
          },
        ],
      },
    }
  }

  // Default chat mode
  return {
    version: '1.0',
    mode: 'chat',
    persistent_chat: true,
    layout: { type: 'stack', children: [] },
  }
}

export { ui }
