import { Hono } from 'hono'
import { getSql, type Sql } from '@daemon/db'
import type { AuthEnv } from '../middleware/auth'
import { isUuid, readJson } from '../request'

const sessions = new Hono<AuthEnv>()

// List all sessions for the user
sessions.get('/v1/sessions', async (c) => {
  try {
    const userId = c.get('userId')
    const sql = getSql()

    const result = await sql`
      SELECT
        s.id as session_id,
        s.title,
        s.last_activity as last_message_at,
        s.created_at,
        COALESCE(m.message_count, 0) as message_count,
        m.first_message
      FROM sessions s
      LEFT JOIN LATERAL (
        SELECT
          COUNT(*) as message_count,
          (SELECT content FROM messages m2
           WHERE m2.session_id = s.id AND m2.role = 'user'
           ORDER BY m2.created_at ASC LIMIT 1) as first_message
        FROM messages
        WHERE messages.session_id = s.id
      ) m ON true
      WHERE s.user_id = ${userId}
      ORDER BY s.last_activity DESC
      LIMIT 50
    `

    return c.json({ sessions: result })
  } catch (err) {
    console.error('Sessions list error:', err)
    return c.json({ sessions: [], error: 'Failed to fetch sessions' }, 500)
  }
})

// Get messages for a specific session
sessions.get('/v1/sessions/:sessionId/messages', async (c) => {
  try {
    const userId = c.get('userId')
    const sessionId = c.req.param('sessionId')
    if (!isUuid(sessionId)) return c.json({ error: 'Session not found' }, 404)

    const messages = await getSql()`
      SELECT id, role, content, metadata, created_at AS "createdAt"
      FROM messages
      WHERE user_id = ${userId} AND session_id = ${sessionId}
      ORDER BY created_at ASC
    `

    return c.json({ messages })
  } catch (err) {
    console.error('Session messages error:', err)
    return c.json({ messages: [], error: 'Failed to fetch messages' }, 500)
  }
})

// Update session title
sessions.patch('/v1/sessions/:id', async (c) => {
  try {
    const userId = c.get('userId')
    const id = c.req.param('id')
    const title = (await readJson(c))?.title
    if (typeof title !== 'string' || !title.trim()) return c.json({ error: 'title is required' }, 400)
    if (!isUuid(id)) return c.json({ error: 'Session not found' }, 404)

    const [session] = await getSql()`
      UPDATE sessions SET title = ${title.trim()}
      WHERE id = ${id} AND user_id = ${userId}
      RETURNING id
    `
    if (!session) return c.json({ error: 'Session not found' }, 404)

    return c.json({ success: true })
  } catch (err) {
    console.error('Session update error:', err)
    return c.json({ error: 'Failed to update session' }, 500)
  }
})

// Delete a session with its messages, memories, approvals, and runs
sessions.delete('/v1/sessions/:id', async (c) => {
  try {
    const userId = c.get('userId')
    const id = c.req.param('id')
    if (!isUuid(id)) return c.json({ error: 'Session not found' }, 404)

    await getSql().begin(async (tx) => {
      const sql = tx as unknown as Sql // the postgres types drop the call signature
      // First, so that this waits for a write in progress, and later writes find no session. See `withSession`.
      await sql`DELETE FROM sessions WHERE id = ${id} AND user_id = ${userId}`
      await sql`DELETE FROM messages WHERE session_id = ${id} AND user_id = ${userId}`
      await sql`DELETE FROM episodes WHERE metadata->>'session_id' = ${id} AND user_id = ${userId}`
      await sql`DELETE FROM approvals WHERE session_id = ${id} AND user_id = ${userId}`
      await sql`DELETE FROM agent_runs WHERE session_id = ${id} AND user_id = ${userId}`
    })

    return c.json({ success: true })
  } catch (err) {
    console.error('Session delete error:', err)
    return c.json({ error: 'Failed to delete session' }, 500)
  }
})

export { sessions }
