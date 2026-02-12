import type { ToolDefinition } from '@daemon/shared'
import { getSql } from '@daemon/db'
import { calculateNextDueAt } from '../utils/recurrence'

export const dismissReminder: ToolDefinition = {
  name: 'dismiss_reminder',
  description: 'Dismiss a reminder without completing it. For recurring reminders, use stop_series=true to cancel all future occurrences, or false (default) to skip just this one and schedule the next.',
  parameters: {
    type: 'object',
    properties: {
      reminder_id: {
        type: 'string',
        description: 'The UUID of the reminder to dismiss',
      },
      stop_series: {
        type: 'boolean',
        description: 'If true, stop the entire recurring series. If false (default), dismiss this occurrence but keep the series going.',
        default: false,
      },
    },
    required: ['reminder_id'],
  },
  skillId: 'reminders',
  riskLevel: 'safe',
  execute: async (params: unknown, ctx) => {
    const input = params as Record<string, unknown>
    const stopSeries = (input.stop_series as boolean) ?? false
    const sql = getSql()

    const [existing] = await sql`
      SELECT id, title, message, due_at, recurrence, source, metadata
      FROM reminders
      WHERE id = ${input.reminder_id as string}
        AND user_id = ${ctx.userId}
    `

    if (!existing) {
      return { success: false, error: 'Reminder not found or not owned by user.' }
    }

    // Mark as dismissed
    await sql`
      UPDATE reminders
      SET status = 'dismissed', updated_at = now()
      WHERE id = ${existing.id}
    `

    // If recurring and not stopping the series, spawn next occurrence
    if (existing.recurrence && !stopSeries) {
      const recurrence = existing.recurrence as { interval: string; days_of_week?: string[] }
      const next = calculateNextDueAt(new Date(existing.due_at as string), recurrence)

      if (!next) {
        return { success: true, message: `Reminder "${existing.title}" dismissed.` }
      }

      await sql`
        INSERT INTO reminders (user_id, title, message, due_at, recurrence, source, metadata)
        VALUES (
          ${ctx.userId},
          ${existing.title},
          ${existing.message},
          ${next.toISOString()},
          ${sql.json(existing.recurrence)},
          ${existing.source},
          ${existing.metadata ? sql.json(existing.metadata) : null}
        )
      `

      return {
        success: true,
        message: `Reminder "${existing.title}" skipped. Next occurrence: ${next.toLocaleString()}.`,
      }
    }

    if (existing.recurrence && stopSeries) {
      return {
        success: true,
        message: `Recurring reminder "${existing.title}" cancelled. No more future occurrences.`,
      }
    }

    return {
      success: true,
      message: `Reminder "${existing.title}" dismissed.`,
    }
  },
}
