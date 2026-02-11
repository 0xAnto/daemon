import { createMiddleware } from 'hono/factory'
import { getRawSql } from '@daemon/db/src/client'

export type AuthEnv = {
  Variables: {
    userId: string
  }
}

/** Real auth middleware: validates Bearer token against auth_sessions */
export const authMiddleware = createMiddleware<AuthEnv>(async (c, next) => {
  const authHeader = c.req.header('Authorization')

  if (!authHeader?.startsWith('Bearer ')) {
    return c.json({ error: 'Unauthorized' }, 401)
  }

  const token = authHeader.slice(7)
  const sql = getRawSql()

  const [session] = await sql`
    SELECT user_id FROM auth_sessions
    WHERE token = ${token} AND expires_at > now()
  `

  if (!session) {
    return c.json({ error: 'Unauthorized' }, 401)
  }

  c.set('userId', session.user_id)
  await next()
})
