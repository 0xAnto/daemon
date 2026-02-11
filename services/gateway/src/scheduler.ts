import { getRawSql } from '@daemon/db/src/client'

const POLL_INTERVAL_MS = 60_000 // 1 minute

export function startReminderScheduler(): void {
  console.log('Reminder scheduler started (polling every 60s)')

  setInterval(async () => {
    try {
      await processDueReminders()
    } catch (err) {
      console.error('Reminder scheduler error:', err)
    }
  }, POLL_INTERVAL_MS)
}

async function processDueReminders(): Promise<void> {
  const sql = getRawSql()

  // Find due reminders
  const dueReminders = await sql`
    SELECT id, user_id, title, message, recurrence
    FROM reminders
    WHERE status = 'pending'
      AND due_at <= now()
    ORDER BY due_at ASC
    LIMIT 50
  `

  if (dueReminders.length === 0) return

  console.log(`Processing ${dueReminders.length} due reminder(s)`)

  for (const reminder of dueReminders) {
    // Create notification
    await sql`
      INSERT INTO notifications (user_id, reminder_id, title, body)
      VALUES (${reminder.user_id}, ${reminder.id}, ${reminder.title}, ${reminder.message})
    `

    // Mark reminder as triggered
    await sql`
      UPDATE reminders
      SET status = 'triggered', updated_at = now()
      WHERE id = ${reminder.id}
    `

    // Handle recurrence — create next occurrence
    if (reminder.recurrence) {
      const recurrence = reminder.recurrence as { interval: string; days_of_week?: string[] }
      const nextDueAt = calculateNextDueAt(new Date(), recurrence)

      if (nextDueAt) {
        await sql`
          INSERT INTO reminders (user_id, title, message, due_at, recurrence, source, metadata)
          VALUES (
            ${reminder.user_id},
            ${reminder.title},
            ${reminder.message},
            ${nextDueAt},
            ${JSON.stringify(recurrence)},
            'system',
            ${JSON.stringify({ parent_reminder_id: reminder.id })}
          )
        `
      }
    }
  }
}

function calculateNextDueAt(
  from: Date,
  recurrence: { interval: string; days_of_week?: string[] },
): Date | null {
  const next = new Date(from)

  switch (recurrence.interval) {
    case 'daily':
      next.setDate(next.getDate() + 1)
      return next

    case 'weekly':
      if (recurrence.days_of_week && recurrence.days_of_week.length > 0) {
        const dayMap: Record<string, number> = {
          sunday: 0, monday: 1, tuesday: 2, wednesday: 3,
          thursday: 4, friday: 5, saturday: 6,
        }
        const targetDays = recurrence.days_of_week
          .map((d) => dayMap[d.toLowerCase()])
          .filter((d) => d !== undefined)
          .sort((a, b) => a - b)

        if (targetDays.length === 0) {
          next.setDate(next.getDate() + 7)
          return next
        }

        const currentDay = next.getDay()
        const nextDay = targetDays.find((d) => d > currentDay) ?? targetDays[0]
        const daysUntil = nextDay > currentDay
          ? nextDay - currentDay
          : 7 - currentDay + nextDay
        next.setDate(next.getDate() + daysUntil)
        return next
      }
      next.setDate(next.getDate() + 7)
      return next

    case 'monthly':
      next.setMonth(next.getMonth() + 1)
      return next

    default:
      return null
  }
}
