import { Hono } from 'hono'
import { streamSSE } from 'hono/streaming'
import { getSql } from '@daemon/db'
import { ModelError } from '@daemon/agent-runtime'
import { safeTimezone } from '@daemon/skill-fitness'
import { loadAgentConfig, runtime } from '../agent'
import type { AuthEnv } from '../middleware/auth'
import { isUuid, readJson } from '../request'

const MAX_MESSAGE_CHARS = 8000
const KEEP_ALIVE_MS = 20_000

const chat = new Hono<AuthEnv>()

chat.post('/v1/chat', async (c) => {
  const userId = c.get('userId')
  const body = await readJson(c)
  if (!body) return c.json({ error: 'The body must be a JSON object' }, 400)

  const { sessionId, timezone } = body
  if (!isUuid(sessionId)) return c.json({ error: 'sessionId must be a UUID' }, 400)
  if (typeof body.message !== 'string') return c.json({ error: 'message is required' }, 400)
  const message = body.message.replaceAll('\0', '').trim() // Postgres text cannot hold a NUL character
  if (!message) return c.json({ error: 'message is required' }, 400)
  if (message.length > MAX_MESSAGE_CHARS) {
    return c.json({ error: `The message is too long. The limit is ${MAX_MESSAGE_CHARS} characters.` }, 400)
  }

  // The first message is the title. A session of another user gives no row.
  const [session] = await getSql()`
    INSERT INTO sessions (id, user_id, title)
    VALUES (${sessionId}, ${userId}, ${message.slice(0, 60)})
    ON CONFLICT (id) DO UPDATE SET last_activity = now(), title = COALESCE(sessions.title, EXCLUDED.title)
      WHERE sessions.user_id = ${userId}
    RETURNING id
  `
  if (!session) return c.json({ error: 'Session not found' }, 404)

  const config = await loadAgentConfig(userId)
  const input = {
    userId,
    sessionId,
    message,
    skillId: 'fitness',
    timezone: safeTimezone(typeof timezone === 'string' ? timezone : null),
    signal: c.req.raw.signal,
  }

  return streamSSE(c, async (stream) => {
    // The server closes a connection without output, for example during a long reasoning step.
    const keepAlive = setInterval(() => stream.write(': keep-alive\n\n'), KEEP_ALIVE_MS)
    try {
      for await (const chunk of runtime.execute(config, input)) {
        if (stream.aborted) break
        await stream.writeSSE({ data: JSON.stringify(chunk), event: chunk.type })
      }
    } catch (err) {
      console.error('Chat error:', err)
      const error = err instanceof ModelError ? err.message : 'Something went wrong on the server. Try again.'
      await stream.writeSSE({ data: JSON.stringify({ type: 'error', error }), event: 'error' })
    } finally {
      clearInterval(keepAlive)
    }
  })
})

export { chat }
