import { Hono } from 'hono'
import { getSql } from '@daemon/db'
import type { AuthEnv } from '../middleware/auth'

const notificationsRoutes = new Hono<AuthEnv>()

notificationsRoutes.get('/v1/notifications', async (c) => {
  const userId = c.get('userId')
  const sql = getSql()

  const rows = await sql`
    SELECT id, reminder_id, title, body, read, created_at
    FROM notifications
    WHERE user_id = ${userId}
    ORDER BY created_at DESC
    LIMIT 20
  `

  return c.json({
    notifications: rows.map((n: any) => ({
      id: n.id,
      reminderId: n.reminder_id,
      title: n.title,
      body: n.body,
      read: n.read,
      createdAt: new Date(n.created_at).toISOString(),
    })),
  })
})

notificationsRoutes.get('/v1/notifications/unread-count', async (c) => {
  const userId = c.get('userId')
  const sql = getSql()

  const [result] = await sql`
    SELECT count(*)::int as count
    FROM notifications
    WHERE user_id = ${userId} AND read = false
  `

  return c.json({ count: result.count })
})

notificationsRoutes.patch('/v1/notifications/:id/read', async (c) => {
  const userId = c.get('userId')
  const id = c.req.param('id')
  const sql = getSql()

  const result = await sql`
    UPDATE notifications SET read = true
    WHERE id = ${id} AND user_id = ${userId}
    RETURNING id
  `

  if (!result.length) {
    return c.json({ error: 'Notification not found' }, 404)
  }

  return c.json({ success: true })
})

export { notificationsRoutes }
