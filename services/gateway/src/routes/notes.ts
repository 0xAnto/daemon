import { Hono } from 'hono'
import { MemoryService } from '@daemon/memory-service'
import { getDb } from '@daemon/db'
import { sql } from 'drizzle-orm'
import type { AuthEnv } from '../middleware/auth'

const notesRoutes = new Hono<AuthEnv>()

// GET /v1/notes — list all notes
notesRoutes.get('/v1/notes', async (c) => {
  try {
    const userId = c.get('userId')
    const service = new MemoryService(getDb())
    const notes = await service.structured.query(userId, 'notes', 'note', 50)
    return c.json({ notes })
  } catch (err) {
    console.error('Notes fetch error:', err)
    return c.json({ notes: [], error: 'Failed to fetch notes' }, 500)
  }
})

// POST /v1/notes — create a note
notesRoutes.post('/v1/notes', async (c) => {
  try {
    const userId = c.get('userId')
    const body = await c.req.json<{ title: string; content: string; tags?: string[] }>()

    if (!body.title) {
      return c.json({ error: 'title is required' }, 400)
    }

    const service = new MemoryService(getDb())
    const noteId = await service.structured.insert(userId, 'notes', 'note', {
      title: body.title,
      content: body.content ?? '',
      tags: body.tags ?? [],
      pinned: false,
    })

    return c.json({ note: { id: noteId, title: body.title } }, 201)
  } catch (err) {
    console.error('Note create error:', err)
    return c.json({ error: 'Failed to create note' }, 500)
  }
})

// PATCH /v1/notes/:id — update a note
notesRoutes.patch('/v1/notes/:id', async (c) => {
  try {
    const userId = c.get('userId')
    const noteId = c.req.param('id')
    const body = await c.req.json<{ title?: string; content?: string; tags?: string[]; pinned?: boolean }>()
    const db = getDb()

    // Build the JSONB update
    const updates: Record<string, unknown> = {}
    if (body.title !== undefined) updates.title = body.title
    if (body.content !== undefined) updates.content = body.content
    if (body.tags !== undefined) updates.tags = body.tags
    if (body.pinned !== undefined) updates.pinned = body.pinned

    const result = await db.execute(sql`
      UPDATE skill_data
      SET data = data || ${JSON.stringify(updates)}::jsonb,
          updated_at = now()
      WHERE id = ${noteId}
        AND user_id = ${userId}
        AND skill_id = 'notes'
        AND entity_type = 'note'
      RETURNING *
    `)

    const rows = result as unknown as Record<string, unknown>[]
    if (!rows.length) {
      return c.json({ error: 'Note not found' }, 404)
    }

    return c.json({ note: rows[0] })
  } catch (err) {
    console.error('Note update error:', err)
    return c.json({ error: 'Failed to update note' }, 500)
  }
})

// DELETE /v1/notes/:id — delete a note
notesRoutes.delete('/v1/notes/:id', async (c) => {
  try {
    const userId = c.get('userId')
    const noteId = c.req.param('id')
    const db = getDb()

    const result = await db.execute(sql`
      DELETE FROM skill_data
      WHERE id = ${noteId}
        AND user_id = ${userId}
        AND skill_id = 'notes'
        AND entity_type = 'note'
      RETURNING id
    `)

    const rows = result as unknown as Record<string, unknown>[]
    if (!rows.length) {
      return c.json({ error: 'Note not found' }, 404)
    }

    return c.json({ deleted: true })
  } catch (err) {
    console.error('Note delete error:', err)
    return c.json({ error: 'Failed to delete note' }, 500)
  }
})

export { notesRoutes }
