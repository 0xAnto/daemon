const DAY_MAP: Record<string, number> = {
  sunday: 0, monday: 1, tuesday: 2, wednesday: 3,
  thursday: 4, friday: 5, saturday: 6,
}

export function calculateNextDueAt(
  from: Date,
  recurrence: { interval: string; days_of_week?: string[] },
): Date | null {
  const next = new Date(from)

  switch (recurrence.interval) {
    case 'daily':
      next.setDate(next.getDate() + 1)
      return next

    case 'weekly': {
      if (recurrence.days_of_week && recurrence.days_of_week.length > 0) {
        const targetDays = recurrence.days_of_week
          .map((d) => DAY_MAP[d.toLowerCase()])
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
        next.setDate(next.getDate() + (daysUntil || 7))
        return next
      }
      next.setDate(next.getDate() + 7)
      return next
    }

    case 'monthly':
      next.setMonth(next.getMonth() + 1)
      return next

    default:
      return null
  }
}
