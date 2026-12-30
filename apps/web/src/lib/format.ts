import type { ExerciseSets, WorkoutRecord } from '@/types'

/** A YYYY-MM-DD value is a local calendar day, not midnight UTC. */
export function parseDate(value: string): Date {
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  return day ? new Date(Number(day[1]), Number(day[2]) - 1, Number(day[3])) : new Date(value)
}

export function dayKey(date: Date): string {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
}

export function formatDay(value: string | Date, options: Intl.DateTimeFormatOptions = {}): string {
  const date = typeof value === 'string' ? parseDate(value) : value
  if (Number.isNaN(date.getTime())) return String(value)
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...options })
}

export function formatDateTime(value: string): string {
  return new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

export function formatTime(value: string): string {
  return new Date(value).toLocaleTimeString(undefined, { timeStyle: 'short' })
}

/** "Today", "Yesterday", "3 days ago", or a date. */
export function formatRelativeDay(value: string): string {
  const date = parseDate(value)
  if (Number.isNaN(date.getTime())) return value
  const days = Math.round((addDays(new Date(), 0).getTime() - addDays(date, 0).getTime()) / 86_400_000)
  if (days < 0 || days > 6) return formatDay(date)
  const text = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' }).format(-days, 'day')
  return text[0].toUpperCase() + text.slice(1)
}

export function formatMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = Math.round(minutes % 60)
  return [h > 0 && `${h} h`, (m > 0 || h === 0) && `${m} min`].filter(Boolean).join(' ')
}

/** "5:30 /km", or "27.3 km/h" for a ride. Old rows have the unit in the value. */
export function formatPace(pace: string, type: string): string {
  const perKm = pace.replace(/\s*\/\s*km$/, '')
  const [min, sec] = perKm.split(':').map(Number)
  const minutes = min + (sec || 0) / 60
  return /cycl|bik|ride/i.test(type) && minutes > 0 ? `${formatNumber(60 / minutes)} km/h` : `${perKm} /km`
}

export function formatHeartRate(bpm: number): string {
  return `${Math.round(bpm)} bpm`
}

export function formatNumber(value: number, digits = 1): string {
  return value.toLocaleString(undefined, { maximumFractionDigits: digits })
}

export function formatLatency(ms: number | null): string {
  if (ms === null) return '–'
  return ms < 1000 ? `${Math.round(ms)}\u00a0ms` : `${(ms / 1000).toFixed(1)}\u00a0s`
}

export function formatCost(usd: number | null): string {
  if (usd === null) return 'Unknown'
  return usd > 0 && usd < 0.0001 ? '< $0.0001' : `$${usd.toFixed(4)}`
}

export function plural(count: number, noun: string): string {
  return `${formatNumber(count)} ${noun}${count === 1 ? '' : 's'}`
}

export function capitalize(text: string): string {
  const words = text.replace(/[_-]+/g, ' ').trim()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** "Bench press 3 × 5 at 80 kg". Different sets become "5 × 80 kg, 3 × 85 kg". */
export function formatExercise(exercise: string | ExerciseSets): string {
  if (typeof exercise === 'string') return exercise
  const sets = Array.isArray(exercise.sets) ? exercise.sets : []
  if (sets.length === 0) return exercise.name
  const [first] = sets
  if (sets.every((s) => s.reps === first.reps && s.weight_kg === first.weight_kg)) {
    const load = first.weight_kg ? ` at ${formatNumber(first.weight_kg)} kg` : ''
    return `${exercise.name} ${sets.length} × ${first.reps}${load}`
  }
  const list = sets.map((s) => `${s.reps}${s.weight_kg ? ` × ${formatNumber(s.weight_kg)} kg` : ''}`)
  return `${exercise.name} ${list.join(', ')}`
}

export function workoutDate(workout: WorkoutRecord): string {
  return workout.data.date ?? workout.createdAt
}
