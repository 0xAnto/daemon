import type { ToolDefinition } from '@daemon/shared'
import { getDb, reminders } from '@daemon/db'
import { eq, and, desc } from 'drizzle-orm'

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
    const db = getDb()

    const rows = await db
      .select()
      .from(reminders)
      .where(
        and(
          eq(reminders.userId, ctx.userId),
          eq(reminders.status, status),
        ),
      )
      .orderBy(desc(reminders.dueAt))
      .limit(20)

    return {
      reminders: rows.map((r) => ({
        id: r.id,
        title: r.title,
        message: r.message,
        due_at: r.dueAt.toISOString(),
        recurrence: r.recurrence,
        status: r.status,
      })),
      count: rows.length,
    }
  },
}
