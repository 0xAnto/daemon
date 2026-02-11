import { Hono } from 'hono'
import { MemoryService } from '@daemon/memory-service'
import { getDb } from '@daemon/db'
import { sql } from 'drizzle-orm'
import type { AuthEnv } from '../middleware/auth'

const memory = new Hono<AuthEnv>()

memory.get('/v1/memory/profile', async (c) => {
  try {
    const userId = c.get('userId')
    const service = new MemoryService(getDb())
    const facts = await service.profile.getAll(userId)
    return c.json({ facts })
  } catch (err) {
    console.error('Profile fetch error:', err)
    return c.json({ facts: [], error: 'Failed to fetch profile' }, 500)
  }
})

memory.get('/v1/memory/episodes', async (c) => {
  try {
    const userId = c.get('userId')
    const service = new MemoryService(getDb())
    const episodes = await service.episodic.getRecent(userId, 10)
    return c.json({ episodes })
  } catch (err) {
    console.error('Episodes fetch error:', err)
    return c.json({ episodes: [], error: 'Failed to fetch episodes' }, 500)
  }
})

memory.get('/v1/memory/workouts', async (c) => {
  try {
    const userId = c.get('userId')
    const service = new MemoryService(getDb())
    const workouts = await service.structured.query(userId, 'fitness', 'workout', 20)
    return c.json({ workouts })
  } catch (err) {
    console.error('Workouts fetch error:', err)
    return c.json({ workouts: [], error: 'Failed to fetch workouts' }, 500)
  }
})

// Aggregated workout statistics
memory.get('/v1/memory/workouts/stats', async (c) => {
  try {
    const userId = c.get('userId')
    const db = getDb()

    const result = await db.execute(sql`
      SELECT
        COUNT(*) as total_workouts,
        COALESCE(SUM((data->>'duration_min')::numeric), 0) as total_minutes,
        COALESCE(SUM((data->>'distance_km')::numeric), 0) as total_distance_km,
        COALESCE(AVG((data->>'duration_min')::numeric), 0) as avg_duration,
        COUNT(CASE WHEN created_at > now() - interval '7 days' THEN 1 END) as workouts_this_week,
        COUNT(CASE WHEN created_at > now() - interval '30 days' THEN 1 END) as workouts_this_month
      FROM skill_data
      WHERE user_id = ${userId}
        AND skill_id = 'fitness'
        AND entity_type = 'workout'
    `)

    const raw = (result as unknown as Record<string, unknown>[])[0] ?? {}
    return c.json({
      stats: {
        totalWorkouts: Number(raw.total_workouts ?? 0),
        totalMinutes: Number(raw.total_minutes ?? 0),
        totalDistance: Math.round(Number(raw.total_distance_km ?? 0) * 10) / 10,
        avgDuration: Math.round(Number(raw.avg_duration ?? 0)),
        weeklyCount: Number(raw.workouts_this_week ?? 0),
        monthlyCount: Number(raw.workouts_this_month ?? 0),
      },
    })
  } catch (err) {
    console.error('Workout stats error:', err)
    return c.json({
      stats: { totalWorkouts: 0, totalMinutes: 0, totalDistance: 0, avgDuration: 0, weeklyCount: 0, monthlyCount: 0 },
      error: 'Failed to fetch workout stats',
    }, 500)
  }
})

// Training plans
memory.get('/v1/memory/training-plans', async (c) => {
  try {
    const userId = c.get('userId')
    const service = new MemoryService(getDb())
    const [fitnessPlans, learningPlans] = await Promise.all([
      service.structured.query(userId, 'fitness', 'training_plan', 5),
      service.structured.query(userId, 'learning', 'training_plan', 5),
    ])
    const plans = [...fitnessPlans, ...learningPlans]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    return c.json({ plans })
  } catch (err) {
    console.error('Training plans fetch error:', err)
    return c.json({ plans: [], error: 'Failed to fetch training plans' }, 500)
  }
})

// Practice sessions (learning skill)
memory.get('/v1/memory/practice-sessions', async (c) => {
  try {
    const userId = c.get('userId')
    const service = new MemoryService(getDb())
    const sessions = await service.structured.query(userId, 'learning', 'practice_session', 20)
    return c.json({ sessions })
  } catch (err) {
    console.error('Practice sessions fetch error:', err)
    return c.json({ sessions: [], error: 'Failed to fetch practice sessions' }, 500)
  }
})

memory.get('/v1/memory/practice-sessions/stats', async (c) => {
  try {
    const userId = c.get('userId')
    const db = getDb()

    const result = await db.execute(sql`
      SELECT
        COUNT(*) as total_sessions,
        COALESCE(SUM((data->>'duration_min')::numeric), 0) as total_minutes,
        COUNT(CASE WHEN created_at > now() - interval '7 days' THEN 1 END) as sessions_this_week
      FROM skill_data
      WHERE user_id = ${userId}
        AND skill_id = 'learning'
        AND entity_type = 'practice_session'
    `)

    const raw = (result as unknown as Record<string, unknown>[])[0] ?? {}
    return c.json({
      stats: {
        totalSessions: Number(raw.total_sessions ?? 0),
        totalMinutes: Number(raw.total_minutes ?? 0),
        sessionsThisWeek: Number(raw.sessions_this_week ?? 0),
      },
    })
  } catch (err) {
    console.error('Practice stats error:', err)
    return c.json({
      stats: { totalSessions: 0, totalMinutes: 0, sessionsThisWeek: 0 },
      error: 'Failed to fetch practice stats',
    }, 500)
  }
})

export { memory }
