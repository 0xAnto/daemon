const DAY_MS = 86_400_000

/** Days of the week. Week 1 of a plan starts on Monday. */
export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

export function safeTimezone(timezone: string | null | undefined): string {
  if (!timezone) return 'UTC'
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timezone })
    return timezone
  } catch {
    return 'UTC'
  }
}

/** The calendar date (YYYY-MM-DD) of an instant in a time zone. */
export function dateIn(timezone: string, instant: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTimezone(timezone),
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(instant)
}

/** False for a wrong format and for a date that does not exist, such as 2026-02-31. */
export function isValidDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false
  const parsed = new Date(`${date}T00:00:00Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(date)
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10)
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS)
}

/** 0 = Monday. */
export function weekday(date: string): number {
  return (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7
}

export function mondayOf(date: string): string {
  return addDays(date, -weekday(date))
}

/** Index in DAYS for "Monday", "mon", "Tues." and so on. -1 if it is not a day. */
export function dayIndex(day: string): number {
  const text = day.trim().toLowerCase().replace(/\.$/, '')
  if (text.length < 3) return -1
  const aliases: Record<string, number> = { tues: 1, weds: 2, thur: 3, thurs: 3 }
  return aliases[text] ?? DAYS.findIndex((d) => d.toLowerCase() === text || d.slice(0, 3).toLowerCase() === text)
}
