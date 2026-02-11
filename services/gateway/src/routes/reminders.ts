import { Hono } from 'hono'
import { getDb, reminders } from '@daemon/db'
import { eq, and, desc } from 'drizzle-orm'
import type { AuthEnv } from '../middleware/auth'

const remindersRoutes = new Hono<AuthEnv>()

// List reminders (optional status filter)
remindersRoutes.get('/v1/reminders', async (c) => {
  const userId = c.get('userId')
  const status = c.req.query('status')
  const db = getDb()

  const conditions = [eq(reminders.userId, userId)]
  if (status) {
    conditions.push(eq(reminders.status, status))
  }

  const rows = await db
    .select()
    .from(reminders)
    .where(and(...conditions))
    .orderBy(desc(reminders.dueAt))
    .limit(50)

  return c.json({
    reminders: rows.map((r) => ({
      id: r.id,
      title: r.title,
      message: r.message,
      dueAt: r.dueAt.toISOString(),
      recurrence: r.recurrence,
      status: r.status,
      source: r.source,
      createdAt: r.createdAt.toISOString(),
    })),
  })
})

// Create reminder
remindersRoutes.post('/v1/reminders', async (c) => {
  const userId = c.get('userId')
  const body = await c.req.json<{
    title: string
    message?: string
    dueAt: string
    recurrence?: Record<string, unknown>
  }>()

  if (!body.title || !body.dueAt) {
    return c.json({ error: 'title and dueAt are required' }, 400)
  }

  const dueAt = new Date(body.dueAt)
  if (isNaN(dueAt.getTime())) {
    return c.json({ error: 'Invalid dueAt date format' }, 400)
  }

  const db = getDb()
  const [row] = await db
    .insert(reminders)
    .values({
      userId,
      title: body.title,
      message: body.message ?? null,
      dueAt,
      recurrence: body.recurrence ?? null,
      source: 'user',
    })
    .returning()

  return c.json({ reminder: { ...row, dueAt: row.dueAt.toISOString(), createdAt: row.createdAt.toISOString() } }, 201)
})

// Update reminder status
remindersRoutes.patch('/v1/reminders/:id', async (c) => {
  const userId = c.get('userId')
  const id = c.req.param('id')
  const body = await c.req.json<{ status: string }>()

  if (!body.status) {
    return c.json({ error: 'status is required' }, 400)
  }

  const db = getDb()
  const [updated] = await db
    .update(reminders)
    .set({ status: body.status, updatedAt: new Date() })
    .where(and(eq(reminders.id, id), eq(reminders.userId, userId)))
    .returning({ id: reminders.id })

  if (!updated) {
    return c.json({ error: 'Reminder not found' }, 404)
  }

  return c.json({ success: true })
})

// Delete reminder
remindersRoutes.delete('/v1/reminders/:id', async (c) => {
  const userId = c.get('userId')
  const id = c.req.param('id')
  const db = getDb()

  const [deleted] = await db
    .delete(reminders)
    .where(and(eq(reminders.id, id), eq(reminders.userId, userId)))
    .returning({ id: reminders.id })

  if (!deleted) {
    return c.json({ error: 'Reminder not found' }, 404)
  }

  return c.json({ success: true })
})

export { remindersRoutes }
