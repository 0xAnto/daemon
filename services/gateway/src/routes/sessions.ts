import { Hono } from 'hono'
import { getSql } from '@daemon/db'
import type { AuthEnv } from '../middleware/auth'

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

// Get or create the active session for the user's main chat
sessions.get('/v1/sessions/active', async (c) => {
  try {
    const userId = c.get('userId')
    const sql = getSql()

    const result = await sql`
      SELECT id as session_id, last_activity as last_message_at
      FROM sessions
      WHERE user_id = ${userId}
      ORDER BY last_activity DESC
      LIMIT 1
    `

    if (result.length > 0) {
      return c.json({ sessionId: result[0].session_id })
    }

    const { randomUUID } = await import('crypto')
    const sessionId = randomUUID()
    return c.json({ sessionId })
  } catch (err) {
    console.error('Active session error:', err)
    const { randomUUID } = await import('crypto')
    return c.json({ sessionId: randomUUID() })
  }
})

// Get messages for a specific session
sessions.get('/v1/sessions/:sessionId/messages', async (c) => {
  try {
    const userId = c.get('userId')
    const sessionId = c.req.param('sessionId')
    const sql = getSql()

    const result = await sql`
      SELECT id, user_id, session_id, role, content, skill_id, token_count, created_at
      FROM messages
      WHERE user_id = ${userId} AND session_id = ${sessionId}
      ORDER BY created_at ASC
    `

    return c.json({ messages: result })
  } catch (err) {
    console.error('Session messages error:', err)
    return c.json({ messages: [], error: 'Failed to fetch messages' }, 500)
  }
})

// Create a new session (accepts client-provided id)
sessions.post('/v1/sessions', async (c) => {
  try {
    const userId = c.get('userId')
    const body = await c.req.json<{ id?: string }>().catch(() => ({})) as { id?: string }
    const sql = getSql()

    const { randomUUID } = await import('crypto')
    const sessionId = body.id ?? randomUUID()

    await sql`
      INSERT INTO sessions (id, user_id)
      VALUES (${sessionId}, ${userId})
      ON CONFLICT (id) DO NOTHING
    `

    return c.json({ sessionId })
  } catch (err) {
    console.error('Session create error:', err)
    return c.json({ error: 'Failed to create session' }, 500)
  }
})

// Update session title
sessions.patch('/v1/sessions/:id', async (c) => {
  try {
    const userId = c.get('userId')
    const id = c.req.param('id')
    const body = await c.req.json<{ title: string }>()
    const sql = getSql()

    await sql`
      UPDATE sessions SET title = ${body.title}
      WHERE id = ${id} AND user_id = ${userId}
    `

    return c.json({ success: true })
  } catch (err) {
    console.error('Session update error:', err)
    return c.json({ error: 'Failed to update session' }, 500)
  }
})

// Delete a session and its messages
sessions.delete('/v1/sessions/:id', async (c) => {
  try {
    const userId = c.get('userId')
    const id = c.req.param('id')
    const sql = getSql()

    await sql`DELETE FROM messages WHERE session_id = ${id} AND user_id = ${userId}`
    await sql`DELETE FROM sessions WHERE id = ${id} AND user_id = ${userId}`

    return c.json({ success: true })
  } catch (err) {
    console.error('Session delete error:', err)
    return c.json({ error: 'Failed to delete session' }, 500)
  }
})

export { sessions }
