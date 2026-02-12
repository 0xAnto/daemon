import { Hono } from 'hono'
import { getSql } from '@daemon/db'
import type { AuthEnv } from '../middleware/auth'

const remindersRoutes = new Hono<AuthEnv>()

remindersRoutes.get('/v1/reminders', async (c) => {
  const userId = c.get('userId')
  const status = c.req.query('status')
  const sql = getSql()

  const rows = status
    ? await sql`
        SELECT id, title, message, due_at, recurrence, status, source, created_at
        FROM reminders
        WHERE user_id = ${userId} AND status = ${status}
        ORDER BY due_at DESC
        LIMIT 50
      `
    : await sql`
        SELECT id, title, message, due_at, recurrence, status, source, created_at
        FROM reminders
        WHERE user_id = ${userId}
        ORDER BY due_at DESC
        LIMIT 50
      `

  return c.json({
    reminders: rows.map((r: any) => ({
      id: r.id,
      title: r.title,
      message: r.message,
      dueAt: new Date(r.due_at).toISOString(),
      recurrence: r.recurrence,
      status: r.status,
      source: r.source,
      createdAt: new Date(r.created_at).toISOString(),
    })),
  })
})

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

  const sql = getSql()
  const recurrence = body.recurrence ? JSON.stringify(body.recurrence) : null

  const [row] = await sql`
    INSERT INTO reminders (user_id, title, message, due_at, recurrence, source)
    VALUES (${userId}, ${body.title}, ${body.message ?? null}, ${dueAt}, ${recurrence}::jsonb, 'user')
    RETURNING id, title, message, due_at, recurrence, status, source, created_at
  `

  return c.json({ reminder: { ...row, dueAt: new Date(row.due_at).toISOString(), createdAt: new Date(row.created_at).toISOString() } }, 201)
})

remindersRoutes.patch('/v1/reminders/:id', async (c) => {
  const userId = c.get('userId')
  const id = c.req.param('id')
  const body = await c.req.json<{ status: string }>()

  if (!body.status) {
    return c.json({ error: 'status is required' }, 400)
  }

  const sql = getSql()
  const result = await sql`
    UPDATE reminders SET status = ${body.status}, updated_at = now()
    WHERE id = ${id} AND user_id = ${userId}
    RETURNING id
  `

  if (!result.length) {
    return c.json({ error: 'Reminder not found' }, 404)
  }

  return c.json({ success: true })
})

remindersRoutes.delete('/v1/reminders/:id', async (c) => {
  const userId = c.get('userId')
  const id = c.req.param('id')
  const sql = getSql()

  const result = await sql`
    DELETE FROM reminders WHERE id = ${id} AND user_id = ${userId} RETURNING id
  `

  if (!result.length) {
    return c.json({ error: 'Reminder not found' }, 404)
  }

  return c.json({ success: true })
})

export { remindersRoutes }
