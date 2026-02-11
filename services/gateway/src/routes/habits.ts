import { Hono } from 'hono'
import { getDb } from '@daemon/db'
import { skillData } from '@daemon/db'
import { sql } from 'drizzle-orm'
import type { AuthEnv } from '../middleware/auth'

const habitsRoutes = new Hono<AuthEnv>()

// GET /v1/habits — list habit definitions + completions (last 30 days)
habitsRoutes.get('/v1/habits', async (c) => {
  try {
    const userId = c.get('userId')
    const db = getDb()

    // Fetch habit definitions
    const definitions = await db.execute(sql`
      SELECT id, data, created_at
      FROM skill_data
      WHERE user_id = ${userId}
        AND skill_id = 'habits'
        AND entity_type = 'habit_definition'
      ORDER BY created_at ASC
    `)
    const defs = definitions as unknown as { id: string; data: Record<string, unknown>; created_at: string }[]

    // Fetch completions from last 30 days
    const completions = await db.execute(sql`
      SELECT data
      FROM skill_data
      WHERE user_id = ${userId}
        AND skill_id = 'habits'
        AND entity_type = 'habit_completion'
        AND created_at > now() - interval '30 days'
    `)
    const comps = completions as unknown as { data: Record<string, unknown> }[]

    // Build completion map: habitId -> Set of dates
    const completionMap = new Map<string, Set<string>>()
    for (const comp of comps) {
      const habitId = comp.data.habit_id as string
      const date = comp.data.date as string
      if (!completionMap.has(habitId)) completionMap.set(habitId, new Set())
      completionMap.get(habitId)!.add(date)
    }

    const today = new Date().toISOString().slice(0, 10)
    let todayCount = 0
    let bestStreak = 0

    const habits = defs.map((def) => {
      const dates = completionMap.get(def.id) ?? new Set<string>()
      if (dates.has(today)) todayCount++

      // Build data array for last 30 days
      const data: { date: string; completed: boolean }[] = []
      for (let i = 29; i >= 0; i--) {
        const d = new Date()
        d.setDate(d.getDate() - i)
        const dateStr = d.toISOString().slice(0, 10)
        data.push({ date: dateStr, completed: dates.has(dateStr) })
      }

      // Calculate current streak
      let streak = 0
      for (let i = data.length - 1; i >= 0; i--) {
        if (data[i].completed) streak++
        else break
      }
      if (streak > bestStreak) bestStreak = streak

      return {
        id: def.id,
        name: def.data.name as string,
        icon: def.data.icon as string | undefined,
        data,
        streak,
      }
    })

    return c.json({ habits, todayCount, bestStreak })
  } catch (err) {
    console.error('Habits fetch error:', err)
    return c.json({ habits: [], todayCount: 0, bestStreak: 0, error: 'Failed to fetch habits' }, 500)
  }
})

// POST /v1/habits — create habit definition
habitsRoutes.post('/v1/habits', async (c) => {
  try {
    const userId = c.get('userId')
    const body = await c.req.json<{ name: string; icon?: string }>()

    if (!body.name) {
      return c.json({ error: 'name is required' }, 400)
    }

    const db = getDb()
    const [row] = await db
      .insert(skillData)
      .values({
        userId,
        skillId: 'habits',
        entityType: 'habit_definition',
        data: {
          name: body.name,
          icon: body.icon ?? null,
        },
      })
      .returning({ id: skillData.id })

    return c.json({ habit: { id: row.id, name: body.name, icon: body.icon } }, 201)
  } catch (err) {
    console.error('Habit create error:', err)
    return c.json({ error: 'Failed to create habit' }, 500)
  }
})

// POST /v1/habits/:id/complete — mark habit as completed for today
habitsRoutes.post('/v1/habits/:id/complete', async (c) => {
  try {
    const userId = c.get('userId')
    const habitId = c.req.param('id')
    const today = new Date().toISOString().slice(0, 10)
    const db = getDb()

    // Check if already completed today
    const existing = await db.execute(sql`
      SELECT id FROM skill_data
      WHERE user_id = ${userId}
        AND skill_id = 'habits'
        AND entity_type = 'habit_completion'
        AND data->>'habit_id' = ${habitId}
        AND data->>'date' = ${today}
      LIMIT 1
    `)

    const rows = existing as unknown as Record<string, unknown>[]
    if (rows.length > 0) {
      return c.json({ message: 'Already completed today' })
    }

    await db.insert(skillData).values({
      userId,
      skillId: 'habits',
      entityType: 'habit_completion',
      data: {
        habit_id: habitId,
        date: today,
      },
    })

    return c.json({ success: true, date: today })
  } catch (err) {
    console.error('Habit complete error:', err)
    return c.json({ error: 'Failed to complete habit' }, 500)
  }
})

// DELETE /v1/habits/:id/complete — remove today's completion
habitsRoutes.delete('/v1/habits/:id/complete', async (c) => {
  try {
    const userId = c.get('userId')
    const habitId = c.req.param('id')
    const today = new Date().toISOString().slice(0, 10)
    const db = getDb()

    await db.execute(sql`
      DELETE FROM skill_data
      WHERE user_id = ${userId}
        AND skill_id = 'habits'
        AND entity_type = 'habit_completion'
        AND data->>'habit_id' = ${habitId}
        AND data->>'date' = ${today}
    `)

    return c.json({ success: true })
  } catch (err) {
    console.error('Habit uncomplete error:', err)
    return c.json({ error: 'Failed to uncomplete habit' }, 500)
  }
})

// PATCH /v1/habits/:id — update habit definition
habitsRoutes.patch('/v1/habits/:id', async (c) => {
  try {
    const userId = c.get('userId')
    const habitId = c.req.param('id')
    const body = await c.req.json<{ name?: string; icon?: string }>()
    const db = getDb()

    const updates: Record<string, unknown> = {}
    if (body.name !== undefined) updates.name = body.name
    if (body.icon !== undefined) updates.icon = body.icon

    if (Object.keys(updates).length === 0) {
      return c.json({ error: 'No updates provided' }, 400)
    }

    const result = await db.execute(sql`
      UPDATE skill_data
      SET data = data || ${JSON.stringify(updates)}::jsonb,
          updated_at = now()
      WHERE id = ${habitId}
        AND user_id = ${userId}
        AND skill_id = 'habits'
        AND entity_type = 'habit_definition'
      RETURNING *
    `)

    const rows = result as unknown as Record<string, unknown>[]
    if (!rows.length) {
      return c.json({ error: 'Habit not found' }, 404)
    }

    return c.json({ habit: rows[0] })
  } catch (err) {
    console.error('Habit update error:', err)
    return c.json({ error: 'Failed to update habit' }, 500)
  }
})

export { habitsRoutes }
