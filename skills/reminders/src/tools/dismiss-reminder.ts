import type { ToolDefinition } from '@daemon/shared'
import { getDb, reminders } from '@daemon/db'
import { eq, and } from 'drizzle-orm'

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
    const db = getDb()

    const [existing] = await db
      .select()
      .from(reminders)
      .where(
        and(
          eq(reminders.id, input.reminder_id as string),
          eq(reminders.userId, ctx.userId),
        ),
      )

    if (!existing) {
      return { success: false, error: 'Reminder not found or not owned by user.' }
    }

    // Mark as dismissed
    await db
      .update(reminders)
      .set({ status: 'dismissed', updatedAt: new Date() })
      .where(eq(reminders.id, existing.id))

    // If recurring and not stopping the series, spawn next occurrence
    if (existing.recurrence && !stopSeries) {
      const recurrence = existing.recurrence as Record<string, unknown>
      const interval = recurrence.interval as string

      const next = new Date(existing.dueAt)
      switch (interval) {
        case 'daily':
          next.setDate(next.getDate() + 1)
          break
        case 'weekly': {
          const daysOfWeek = recurrence.days_of_week as string[] | undefined
          if (daysOfWeek && daysOfWeek.length > 0) {
            const dayMap: Record<string, number> = {
              sunday: 0, monday: 1, tuesday: 2, wednesday: 3,
              thursday: 4, friday: 5, saturday: 6,
            }
            const targetDays = daysOfWeek.map((d) => dayMap[d.toLowerCase()]).filter((d) => d !== undefined).sort((a, b) => a - b)
            const currentDay = next.getDay()
            const nextDay = targetDays.find((d) => d > currentDay) ?? targetDays[0]
            const daysToAdd = nextDay > currentDay
              ? nextDay - currentDay
              : 7 - currentDay + nextDay
            next.setDate(next.getDate() + (daysToAdd || 7))
          } else {
            next.setDate(next.getDate() + 7)
          }
          break
        }
        case 'monthly':
          next.setMonth(next.getMonth() + 1)
          break
      }

      await db
        .insert(reminders)
        .values({
          userId: ctx.userId,
          title: existing.title,
          message: existing.message,
          dueAt: next,
          recurrence: existing.recurrence,
          source: existing.source,
          metadata: existing.metadata,
        })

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
