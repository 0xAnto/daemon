import type { ToolDefinition } from '@daemon/shared'
import { getSql } from '@daemon/db'

export const listReminders: ToolDefinition = {
  name: 'list_reminders',
  description: 'List the user\'s pending and upcoming reminders. Use this to check what reminders are already set. Shows recurrence info for recurring reminders.',
  parameters: {
    type: 'object',
    properties: {
      status: {
        type: 'string',
        enum: ['pending', 'triggered', 'completed', 'dismissed'],
        description: 'Filter by status. Defaults to pending.',
        default: 'pending',
      },
    },
    required: [],
  },
  skillId: 'reminders',
  riskLevel: 'safe',
  execute: async (params: unknown, ctx) => {
    const input = params as Record<string, unknown>
    const status = (input.status as string) ?? 'pending'
    const sql = getSql()

    const rows = await sql`
      SELECT id, title, message, due_at, recurrence, status
      FROM reminders
      WHERE user_id = ${ctx.userId}
        AND status = ${status}
      ORDER BY due_at DESC
      LIMIT 20
    `

    return {
      reminders: rows.map((r) => ({
        id: r.id,
        title: r.title,
        message: r.message,
        due_at: new Date(r.due_at as string).toISOString(),
        recurrence: r.recurrence,
        status: r.status,
      })),
      count: rows.length,
    }
  },
}
