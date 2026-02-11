import { Hono } from 'hono'
import { getDb, notifications } from '@daemon/db'
import { eq, and, desc } from 'drizzle-orm'
import { getRawSql } from '@daemon/db/src/client'
import type { AuthEnv } from '../middleware/auth'

const notificationsRoutes = new Hono<AuthEnv>()

// List recent notifications
notificationsRoutes.get('/v1/notifications', async (c) => {
  const userId = c.get('userId')
  const db = getDb()

  const rows = await db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.createdAt))
    .limit(20)

  return c.json({
    notifications: rows.map((n) => ({
      id: n.id,
      reminderId: n.reminderId,
      title: n.title,
      body: n.body,
      read: n.read,
      createdAt: n.createdAt.toISOString(),
    })),
  })
})

// Unread count — registered before :id to avoid route conflict
notificationsRoutes.get('/v1/notifications/unread-count', async (c) => {
  const userId = c.get('userId')
  const sql = getRawSql()

  const [result] = await sql`
    SELECT count(*)::int as count
    FROM notifications
    WHERE user_id = ${userId} AND read = false
  `

  return c.json({ count: result.count })
})

// Mark notification as read
notificationsRoutes.patch('/v1/notifications/:id/read', async (c) => {
  const userId = c.get('userId')
  const id = c.req.param('id')
  const db = getDb()

  const [updated] = await db
    .update(notifications)
    .set({ read: true })
    .where(and(eq(notifications.id, id), eq(notifications.userId, userId)))
    .returning({ id: notifications.id })

  if (!updated) {
    return c.json({ error: 'Notification not found' }, 404)
  }

  return c.json({ success: true })
})

export { notificationsRoutes }
