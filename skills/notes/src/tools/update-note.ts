import type { ToolDefinition } from '@daemon/shared'
import { getDb } from '@daemon/db'
import { sql } from 'drizzle-orm'

export const updateNote: ToolDefinition = {
  name: 'update_note',
  description: 'Update an existing note. Use list_notes first to find the note ID.',
  parameters: {
    type: 'object',
    properties: {
      note_id: {
        type: 'string',
        description: 'The ID of the note to update',
      },
      title: {
        type: 'string',
        description: 'New title for the note',
      },
      content: {
        type: 'string',
        description: 'New content for the note',
      },
      tags: {
        type: 'array',
        items: { type: 'string' },
        description: 'New tags for the note',
      },
    },
    required: ['note_id'],
  },
  skillId: 'notes',
  riskLevel: 'safe',
  execute: async (params: unknown, ctx) => {
    const input = params as Record<string, unknown>
    const db = getDb()

    const updates: Record<string, unknown> = {}
    if (input.title !== undefined) updates.title = input.title
    if (input.content !== undefined) updates.content = input.content
    if (input.tags !== undefined) updates.tags = input.tags

    if (Object.keys(updates).length === 0) {
      return { success: false, message: 'No updates provided' }
    }

    const result = await db.execute(sql`
      UPDATE skill_data
      SET data = data || ${JSON.stringify(updates)}::jsonb,
          updated_at = now()
      WHERE id = ${input.note_id}
        AND user_id = ${ctx.userId}
        AND skill_id = 'notes'
        AND entity_type = 'note'
      RETURNING id
    `)

    const rows = result as unknown as Record<string, unknown>[]
    if (!rows.length) {
      return { success: false, message: 'Note not found' }
    }

    return { success: true, message: `Updated note ${input.note_id}` }
  },
}
