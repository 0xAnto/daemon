import { Hono } from 'hono'
import { getDb, messages } from '@daemon/db'
import { sql } from 'drizzle-orm'
import type { AuthEnv } from '../middleware/auth'

const sessions = new Hono<AuthEnv>()

// List all sessions for the user
sessions.get('/v1/sessions', async (c) => {
  try {
    const userId = c.get('userId')
    const db = getDb()

    const result = await db.execute(sql`
      SELECT
        session_id,
        MAX(created_at) as last_message_at,
        COUNT(*) as message_count,
        (SELECT content FROM messages m2
         WHERE m2.session_id = m.session_id AND m2.role = 'user'
         ORDER BY m2.created_at ASC LIMIT 1) as first_message
      FROM messages m
      WHERE user_id = ${userId}
      GROUP BY session_id
      ORDER BY MAX(created_at) DESC
      LIMIT 50
    `)

    return c.json({ sessions: result })
  } catch (err) {
    console.error('Sessions list error:', err)
    return c.json({ sessions: [], error: 'Failed to fetch sessions' }, 500)
  }
})

// Get or create the active session for the user's main chat
// MUST be before :sessionId route so "active" isn't captured as a param
sessions.get('/v1/sessions/active', async (c) => {
  try {
    const userId = c.get('userId')
    const db = getDb()

    // Find the most recent session
    const result = await db.execute(sql`
      SELECT session_id, MAX(created_at) as last_message_at
      FROM messages
      WHERE user_id = ${userId}
      GROUP BY session_id
      ORDER BY MAX(created_at) DESC
      LIMIT 1
    `)

    const rows = result as unknown as { session_id: string; last_message_at: string }[]
    if (rows.length > 0) {
      return c.json({ sessionId: rows[0].session_id })
    }

    // No existing session — create one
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
    const db = getDb()

    const result = await db
      .select()
      .from(messages)
      .where(
        sql`${messages.userId} = ${userId} AND ${messages.sessionId} = ${sessionId}`
      )
      .orderBy(messages.createdAt)

    return c.json({ messages: result })
  } catch (err) {
    console.error('Session messages error:', err)
    return c.json({ messages: [], error: 'Failed to fetch messages' }, 500)
  }
})

// Create a new session (returns a new session ID)
sessions.post('/v1/sessions', async (c) => {
  try {
    const { randomUUID } = await import('crypto')
    const sessionId = randomUUID()
    return c.json({ sessionId })
  } catch (err) {
    console.error('Session create error:', err)
    return c.json({ error: 'Failed to create session' }, 500)
  }
})

export { sessions }
