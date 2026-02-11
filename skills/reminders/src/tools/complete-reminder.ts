import type { ToolDefinition } from '@daemon/shared'
import { getDb, reminders } from '@daemon/db'
import { eq, and } from 'drizzle-orm'

function getNextDueDate(currentDue: Date, recurrence: Record<string, unknown>): Date {
  const next = new Date(currentDue)
  const interval = recurrence.interval as string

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
        // Find the next target day after current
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
    default:
      next.setDate(next.getDate() + 1)
  }

  return next
}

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
    const db = getDb()

    // Fetch the reminder first to check recurrence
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

    // Mark as completed
    await db
      .update(reminders)
      .set({ status: 'completed', updatedAt: new Date() })
      .where(eq(reminders.id, existing.id))

    // If recurring, create the next occurrence
    if (existing.recurrence) {
      const recurrence = existing.recurrence as Record<string, unknown>
      const nextDue = getNextDueDate(existing.dueAt, recurrence)

      const [nextRow] = await db
        .insert(reminders)
        .values({
          userId: ctx.userId,
          title: existing.title,
          message: existing.message,
          dueAt: nextDue,
          recurrence: existing.recurrence,
          source: existing.source,
          metadata: existing.metadata,
        })
        .returning({ id: reminders.id })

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
