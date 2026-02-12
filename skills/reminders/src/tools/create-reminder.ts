import type { ToolDefinition } from '@daemon/shared'
import { getSql } from '@daemon/db'

export const createReminder: ToolDefinition = {
  name: 'create_reminder',
  description: 'Create a reminder for the user. Parse natural language time expressions into ISO 8601 format. Always confirm the time with the user before creating.',
  parameters: {
    type: 'object',
    properties: {
      title: {
        type: 'string',
        description: 'Short title for the reminder (e.g. "Buy groceries", "Take medication")',
      },
      message: {
        type: 'string',
        description: 'Optional longer description or details',
      },
      due_at: {
        type: 'string',
        description: 'When to trigger the reminder, in ISO 8601 format (e.g. "2025-01-15T09:00:00Z")',
      },
      recurrence: {
        type: 'object',
        description: 'Optional recurrence pattern. Set interval (daily, weekly, monthly) and optionally days_of_week for weekly recurrence.',
        properties: {
          interval: { type: 'string', enum: ['daily', 'weekly', 'monthly'] },
          days_of_week: {
            type: 'array',
            items: { type: 'string', enum: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] },
            description: 'For weekly recurrence, which days to repeat on',
          },
        },
        required: ['interval'],
      },
    },
    required: ['title', 'due_at'],
  },
  skillId: 'reminders',
  riskLevel: 'safe',
  execute: async (params: unknown, ctx) => {
    const input = params as Record<string, unknown>
    const sql = getSql()

    const dueAt = new Date(input.due_at as string)
    if (isNaN(dueAt.getTime())) {
      return { success: false, error: 'Invalid due_at date format. Use ISO 8601.' }
    }

    const recurrenceJson = input.recurrence ? JSON.stringify(input.recurrence) : null

    const [row] = await sql`
      INSERT INTO reminders (user_id, title, message, due_at, recurrence, source)
      VALUES (
        ${ctx.userId},
        ${input.title as string},
        ${(input.message as string) ?? null},
        ${dueAt.toISOString()},
        ${recurrenceJson ? sql`${recurrenceJson}::jsonb` : null},
        'ai'
      )
      RETURNING id
    `

    return {
      success: true,
      reminder_id: row.id,
      message: `Reminder "${input.title}" set for ${dueAt.toLocaleString()}.${input.recurrence ? ` Repeats ${(input.recurrence as Record<string, unknown>).interval}.` : ''}`,
    }
  },
}
