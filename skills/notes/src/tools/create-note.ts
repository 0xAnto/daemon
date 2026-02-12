import type { ToolDefinition } from '@daemon/shared'
import { getSql } from '@daemon/db'

export const createNote: ToolDefinition = {
  name: 'create_note',
  description: 'Create a new note. Call this when the user wants to save a note, thought, or journal entry.',
  parameters: {
    type: 'object',
    properties: {
      title: {
        type: 'string',
        description: 'The title of the note',
      },
      content: {
        type: 'string',
        description: 'The content/body of the note',
      },
      tags: {
        type: 'array',
        items: { type: 'string' },
        description: 'Tags to categorize the note',
      },
    },
    required: ['title', 'content'],
  },
  skillId: 'notes',
  riskLevel: 'safe',
  execute: async (params: unknown, ctx) => {
    const input = params as Record<string, unknown>
    const sql = getSql()

    const noteData = {
      title: input.title,
      content: input.content,
      tags: input.tags ?? [],
      pinned: false,
    }

    const [row] = await sql`
      INSERT INTO skill_data (user_id, skill_id, entity_type, data)
      VALUES (${ctx.userId}, 'notes', 'note', ${sql.json(noteData as Record<string, any>)})
      RETURNING id
    `

    return {
      success: true,
      note_id: row.id,
      message: `Created note: "${input.title}"`,
    }
  },
}
