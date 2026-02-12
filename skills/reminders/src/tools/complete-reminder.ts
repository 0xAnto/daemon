import type { ToolDefinition } from '@daemon/shared'
import { getSql } from '@daemon/db'
import { calculateNextDueAt } from '../utils/recurrence'

export const completeReminder: ToolDefinition = {
  name: 'complete_reminder',
  description: 'Mark a reminder as completed. Use this when the user says they have done the thing the reminder was for. If the reminder is recurring, a new reminder will be automatically created for the next occurrence.',
  parameters: {
    type: 'object',
    properties: {
      reminder_id: {
        type: 'string',
        description: 'The UUID of the reminder to complete',
      },
    },
    required: ['reminder_id'],
  },
  skillId: 'reminders',
  riskLevel: 'safe',
  execute: async (params: unknown, ctx) => {
    const input = params as Record<string, unknown>
    const sql = getSql()

    // Fetch the reminder first to check recurrence
    const [existing] = await sql`
      SELECT id, title, message, due_at, recurrence, source, metadata
      FROM reminders
      WHERE id = ${input.reminder_id as string}
        AND user_id = ${ctx.userId}
    `

    if (!existing) {
      return { success: false, error: 'Reminder not found or not owned by user.' }
    }

    // Mark as completed
    await sql`
      UPDATE reminders
      SET status = 'completed', updated_at = now()
      WHERE id = ${existing.id}
    `

    // If recurring, create the next occurrence
    if (existing.recurrence) {
      const recurrence = existing.recurrence as { interval: string; days_of_week?: string[] }
      const nextDue = calculateNextDueAt(new Date(existing.due_at as string), recurrence)

      if (!nextDue) {
        return { success: true, message: `Reminder "${existing.title}" completed.` }
      }

      const [nextRow] = await sql`
        INSERT INTO reminders (user_id, title, message, due_at, recurrence, source, metadata)
        VALUES (
          ${ctx.userId},
          ${existing.title},
          ${existing.message},
          ${nextDue.toISOString()},
          ${sql.json(existing.recurrence)},
          ${existing.source},
          ${existing.metadata ? sql.json(existing.metadata) : null}
        )
        RETURNING id
      `

      return {
        success: true,
        message: `Reminder "${existing.title}" completed. Next occurrence scheduled for ${nextDue.toLocaleString()}.`,
        next_reminder_id: nextRow.id,
        next_due_at: nextDue.toISOString(),
      }
    }

    return {
      success: true,
      message: `Reminder "${existing.title}" marked as completed.`,
    }
  },
}
