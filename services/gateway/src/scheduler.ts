import { getSql } from '@daemon/db'
import { calculateNextDueAt } from '../../../skills/reminders/src/utils/recurrence'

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
  const sql = getSql()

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

