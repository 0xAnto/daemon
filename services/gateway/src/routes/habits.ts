import { Hono } from 'hono'
import { getSql } from '@daemon/db'
import type { AuthEnv } from '../middleware/auth'

const habitsRoutes = new Hono<AuthEnv>()

habitsRoutes.get('/v1/habits', async (c) => {
  try {
    const userId = c.get('userId')
    const sql = getSql()

    const [defs, comps] = await Promise.all([
      sql`
        SELECT id, data, created_at
        FROM skill_data
        WHERE user_id = ${userId} AND skill_id = 'habits' AND entity_type = 'habit_definition'
        ORDER BY created_at ASC
      `,
      sql`
        SELECT data
        FROM skill_data
        WHERE user_id = ${userId} AND skill_id = 'habits' AND entity_type = 'habit_completion'
          AND created_at > now() - interval '30 days'
      `,
    ])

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

    const habits = defs.map((def: any) => {
      const dates = completionMap.get(def.id) ?? new Set<string>()
      if (dates.has(today)) todayCount++

      const data: { date: string; completed: boolean }[] = []
      for (let i = 29; i >= 0; i--) {
        const d = new Date()
        d.setDate(d.getDate() - i)
        const dateStr = d.toISOString().slice(0, 10)
        data.push({ date: dateStr, completed: dates.has(dateStr) })
      }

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

habitsRoutes.post('/v1/habits', async (c) => {
  try {
    const userId = c.get('userId')
    const body = await c.req.json<{ name: string; icon?: string }>()

    if (!body.name) {
      return c.json({ error: 'name is required' }, 400)
    }

    const sql = getSql()
    const data = { name: body.name, icon: body.icon ?? null }

    const [row] = await sql`
      INSERT INTO skill_data (user_id, skill_id, entity_type, data)
      VALUES (${userId}, 'habits', 'habit_definition', ${sql.json(data)})
      RETURNING id
    `

    return c.json({ habit: { id: row.id, name: body.name, icon: body.icon } }, 201)
  } catch (err) {
    console.error('Habit create error:', err)
    return c.json({ error: 'Failed to create habit' }, 500)
  }
})

habitsRoutes.post('/v1/habits/:id/complete', async (c) => {
  try {
    const userId = c.get('userId')
    const habitId = c.req.param('id')
    const today = new Date().toISOString().slice(0, 10)
    const sql = getSql()

    const existing = await sql`
      SELECT id FROM skill_data
      WHERE user_id = ${userId} AND skill_id = 'habits' AND entity_type = 'habit_completion'
        AND data->>'habit_id' = ${habitId} AND data->>'date' = ${today}
      LIMIT 1
    `

    if (existing.length > 0) {
      return c.json({ message: 'Already completed today' })
    }

    const data = { habit_id: habitId, date: today }
    await sql`
      INSERT INTO skill_data (user_id, skill_id, entity_type, data)
      VALUES (${userId}, 'habits', 'habit_completion', ${sql.json(data)})
    `

    return c.json({ success: true, date: today })
  } catch (err) {
    console.error('Habit complete error:', err)
    return c.json({ error: 'Failed to complete habit' }, 500)
  }
})

habitsRoutes.delete('/v1/habits/:id/complete', async (c) => {
  try {
    const userId = c.get('userId')
    const habitId = c.req.param('id')
    const today = new Date().toISOString().slice(0, 10)
    const sql = getSql()

    await sql`
      DELETE FROM skill_data
      WHERE user_id = ${userId} AND skill_id = 'habits' AND entity_type = 'habit_completion'
        AND data->>'habit_id' = ${habitId} AND data->>'date' = ${today}
    `

    return c.json({ success: true })
  } catch (err) {
    console.error('Habit uncomplete error:', err)
    return c.json({ error: 'Failed to uncomplete habit' }, 500)
  }
})

habitsRoutes.patch('/v1/habits/:id', async (c) => {
  try {
    const userId = c.get('userId')
    const habitId = c.req.param('id')
    const body = await c.req.json<{ name?: string; icon?: string }>()
    const sql = getSql()

    const updates: Record<string, unknown> = {}
    if (body.name !== undefined) updates.name = body.name
    if (body.icon !== undefined) updates.icon = body.icon

    if (Object.keys(updates).length === 0) {
      return c.json({ error: 'No updates provided' }, 400)
    }

    const result = await sql`
      UPDATE skill_data
      SET data = data || ${sql.json(updates as Record<string, any>)}, updated_at = now()
      WHERE id = ${habitId} AND user_id = ${userId} AND skill_id = 'habits' AND entity_type = 'habit_definition'
      RETURNING *
    `

    if (!result.length) {
      return c.json({ error: 'Habit not found' }, 404)
    }

    return c.json({ habit: result[0] })
  } catch (err) {
    console.error('Habit update error:', err)
    return c.json({ error: 'Failed to update habit' }, 500)
  }
})

export { habitsRoutes }
