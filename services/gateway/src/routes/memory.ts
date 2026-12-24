import { Hono } from 'hono'
import { MemoryService } from '@daemon/memory-service'
import { getSql } from '@daemon/db'
import type { AuthEnv } from '../middleware/auth'

const memoryService = new MemoryService(getSql())
const memory = new Hono<AuthEnv>()

memory.get('/v1/memory/profile', async (c) => {
  try {
    const userId = c.get('userId')
    const facts = await memoryService.profile.getAll(userId)
    return c.json({ facts })
  } catch (err) {
    console.error('Profile fetch error:', err)
    return c.json({ facts: [], error: 'Failed to fetch profile' }, 500)
  }
})

memory.get('/v1/memory/episodes', async (c) => {
  try {
    const userId = c.get('userId')
    const episodes = await memoryService.episodic.getRecent(userId, 200)
    return c.json({ episodes })
  } catch (err) {
    console.error('Episodes fetch error:', err)
    return c.json({ episodes: [], error: 'Failed to fetch episodes' }, 500)
  }
})

memory.get('/v1/memory/workouts', async (c) => {
  try {
    const userId = c.get('userId')
    const workouts = await memoryService.structured.query(userId, 'fitness', 'workout', 100)
    return c.json({ workouts })
  } catch (err) {
    console.error('Workouts fetch error:', err)
    return c.json({ workouts: [], error: 'Failed to fetch workouts' }, 500)
  }
})

// PATCH /v1/memory/profile/:id — update a profile fact value
memory.patch('/v1/memory/profile/:id', async (c) => {
  try {
    const userId = c.get('userId')
    const id = c.req.param('id')
    const body = await c.req.json<{ value?: string }>()

    if (!body.value || !body.value.trim()) {
      return c.json({ error: 'Value is required' }, 400)
    }

    const sql = getSql()
    const [fact] = await sql`
      UPDATE profile_memory SET value = ${body.value.trim()}, updated_at = now()
      WHERE id = ${id} AND user_id = ${userId}
      RETURNING id, category, key, value, confidence, source
    `

    if (!fact) {
      return c.json({ error: 'Fact not found' }, 404)
    }

    return c.json({ fact })
  } catch (err) {
    console.error('Update profile fact error:', err)
    return c.json({ error: 'Failed to update profile fact' }, 500)
  }
})

// DELETE /v1/memory/profile/:id — delete a profile fact
memory.delete('/v1/memory/profile/:id', async (c) => {
  try {
    const userId = c.get('userId')
    const id = c.req.param('id')
    const sql = getSql()

    await sql`DELETE FROM profile_memory WHERE id = ${id} AND user_id = ${userId}`

    return c.json({ success: true })
  } catch (err) {
    console.error('Delete profile fact error:', err)
    return c.json({ error: 'Failed to delete profile fact' }, 500)
  }
})

export { memory }
