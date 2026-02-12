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

  const [
    profileFacts,
    workoutStatsRaw,
    recentWorkouts,
    fitnessPlans,
    learningPlans,
    notifResult,
  ] = await Promise.all([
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
    memoryService.structured.query(userId, 'learning', 'training_plan', 5),
    sql`SELECT count(*)::int as count FROM notifications WHERE user_id = ${userId} AND read = false`,
  ])

  const raw = workoutStatsRaw[0]
  const workoutStats = {
    totalWorkouts: Number(raw?.total_workouts ?? 0),
    totalMinutes: Number(raw?.total_minutes ?? 0),
    totalDistance: Math.round(Number(raw?.total_distance_km ?? 0) * 10) / 10,
    weeklyCount: Number(raw?.workouts_this_week ?? 0),
  }

  const trainingPlans = [...fitnessPlans, ...learningPlans]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())

  // Build skill summaries inline (avoids N+1 calls)
  const skillSummaries: Record<string, string> = {}
  skillSummaries['fitness'] = `${workoutStats.weeklyCount} workouts this week`

  // Quick summaries for other skills via parallel queries
  const [learningRow, remindersRow, notesRow, habitsRow] = await Promise.all([
    sql`SELECT COUNT(CASE WHEN created_at > now() - interval '7 days' THEN 1 END) as this_week FROM skill_data WHERE user_id = ${userId} AND skill_id = 'learning' AND entity_type = 'practice_session'`,
    sql`SELECT COUNT(CASE WHEN status = 'pending' THEN 1 END) as pending, COUNT(CASE WHEN status = 'pending' AND due_at < now() THEN 1 END) as overdue FROM reminders WHERE user_id = ${userId}`,
    sql`SELECT COUNT(*) as total, COUNT(CASE WHEN created_at > now() - interval '7 days' THEN 1 END) as this_week FROM skill_data WHERE user_id = ${userId} AND skill_id = 'notes' AND entity_type = 'note'`,
    sql`SELECT COUNT(DISTINCT CASE WHEN entity_type = 'habit_definition' THEN id END) as active, COUNT(DISTINCT CASE WHEN entity_type = 'habit_completion' AND created_at::date = CURRENT_DATE THEN id END) as today FROM skill_data WHERE user_id = ${userId} AND skill_id = 'habits'`,
  ])

  skillSummaries['learning'] = `${learningRow[0]?.this_week ?? 0} sessions this week`
  const pending = Number(remindersRow[0]?.pending ?? 0)
  const overdue = Number(remindersRow[0]?.overdue ?? 0)
  skillSummaries['reminders'] = overdue > 0 ? `${pending} pending, ${overdue} overdue` : `${pending} pending`
  skillSummaries['notes'] = `${notesRow[0]?.total ?? 0} notes, ${notesRow[0]?.this_week ?? 0} this week`
  skillSummaries['habits'] = `${habitsRow[0]?.today ?? 0}/${habitsRow[0]?.active ?? 0} done today`

  const skills = skillCatalog.map((s) => ({
    ...s,
    summary: skillSummaries[s.id] ?? '',
  }))

  return c.json({
    profile: profileFacts,
    skills,
    workoutStats,
    recentWorkouts,
    trainingPlans,
    unreadNotifications: notifResult[0]?.count ?? 0,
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
