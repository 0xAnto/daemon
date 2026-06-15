import { Hono } from 'hono'
import { getSql } from '@daemon/db'
import { MemoryService } from '@daemon/memory-service'
import type { AuthEnv } from '../middleware/auth'

const ui = new Hono<AuthEnv>()
const memoryService = new MemoryService(getSql())

// Get current UI schema based on active skills
ui.get('/v1/ui/schema', async (c) => {
  const userId = c.get('userId')
  const sql = getSql()

  const [agent] = await sql`
    SELECT active_skills, current_mode FROM agents WHERE user_id = ${userId} LIMIT 1
  `

  const activeSkills = (agent?.active_skills ?? ['fitness']) as string[]
  const currentMode = agent?.current_mode ?? 'chat'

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

// Consolidated initial data — replaces ~13 individual API calls on page load
ui.get('/v1/ui/initial-data', async (c) => {
  const userId = c.get('userId')
  const sql = getSql()

  const { skillCatalog } = await import('./skills')

  const [profileFacts, workoutStatsRaw, recentWorkouts, trainingPlans] = await Promise.all([
    memoryService.profile.getAll(userId),
    sql`
      SELECT
        COUNT(*) as total_workouts,
        COALESCE(SUM((data->>'duration_min')::numeric), 0) as total_minutes,
        COALESCE(SUM((data->>'distance_km')::numeric), 0) as total_distance_km,
        COUNT(CASE WHEN created_at > now() - interval '7 days' THEN 1 END) as workouts_this_week
      FROM skill_data
      WHERE user_id = ${userId} AND skill_id = 'fitness' AND entity_type = 'workout'
    `,
    memoryService.structured.query(userId, 'fitness', 'workout', 5),
    memoryService.structured.query(userId, 'fitness', 'training_plan', 5),
  ])

  const raw = workoutStatsRaw[0]
  const workoutStats = {
    totalWorkouts: Number(raw?.total_workouts ?? 0),
    totalMinutes: Number(raw?.total_minutes ?? 0),
    totalDistance: Math.round(Number(raw?.total_distance_km ?? 0) * 10) / 10,
    weeklyCount: Number(raw?.workouts_this_week ?? 0),
  }

  const skills = skillCatalog.map((s) => ({
    ...s,
    summary: s.id === 'fitness' ? `${workoutStats.weeklyCount} workouts this week` : '',
  }))

  return c.json({
    profile: profileFacts,
    skills,
    workoutStats,
    recentWorkouts,
    trainingPlans,
  })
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

  return {
    version: '1.0',
    mode: 'chat',
    persistent_chat: true,
    layout: { type: 'stack', children: [] },
  }
}

export { ui }
