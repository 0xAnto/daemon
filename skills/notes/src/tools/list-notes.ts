import type { ToolDefinition } from '@daemon/shared'
import { getSql } from '@daemon/db'

export const listNotes: ToolDefinition = {
  name: 'list_notes',
  description: 'List the user\'s notes. Use this to search or browse existing notes.',
  parameters: {
    type: 'object',
    properties: {
      search: {
        type: 'string',
        description: 'Optional search term to filter notes by title or content',
      },
      limit: {
        type: 'number',
        description: 'Max number of notes to return (default 10)',
      },
    },
    required: [],
  },
  skillId: 'notes',
  riskLevel: 'safe',
  execute: async (params: unknown, ctx) => {
    const input = params as Record<string, unknown>
    const sql = getSql()
    const limit = Math.min(Number(input.limit ?? 10), 50)
    const search = input.search as string | undefined

    let rows
    if (search) {
      const pattern = `%${search}%`
      rows = await sql`
        SELECT id, data, created_at
        FROM skill_data
        WHERE user_id = ${ctx.userId}
          AND skill_id = 'notes'
          AND entity_type = 'note'
          AND (data->>'title' ILIKE ${pattern} OR data->>'content' ILIKE ${pattern})
        ORDER BY created_at DESC
        LIMIT ${limit}
      `
    } else {
      rows = await sql`
        SELECT id, data, created_at
        FROM skill_data
        WHERE user_id = ${ctx.userId}
          AND skill_id = 'notes'
          AND entity_type = 'note'
        ORDER BY created_at DESC
        LIMIT ${limit}
      `
    }

    return {
      notes: rows.map((r) => ({
        id: r.id,
        title: (r.data as Record<string, unknown>).title,
        content: ((r.data as Record<string, unknown>).content as string)?.slice(0, 200),
        tags: (r.data as Record<string, unknown>).tags,
        created_at: r.created_at,
      })),
      total: rows.length,
    }
  },
}
