import type { ToolDefinition } from '@daemon/shared'
import { getDb } from '@daemon/db'
import { skillData } from '@daemon/db'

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
    const db = getDb()

    const [row] = await db
      .insert(skillData)
      .values({
        userId: ctx.userId,
        skillId: 'notes',
        entityType: 'note',
        data: {
          title: input.title,
          content: input.content,
          tags: input.tags ?? [],
          pinned: false,
        },
      })
      .returning({ id: skillData.id })

    return {
      success: true,
      note_id: row.id,
      message: `Created note: "${input.title}"`,
    }
  },
}
