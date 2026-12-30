import { dateIn } from '../domain/dates'
import { WORKOUT_TYPES, formatPace, type Split } from '../domain/workout'
import { ImportError, type RawActivity } from './raw'
import { kmSplits, readTrace } from './trace'

/** The data of an activity. It has no positions. */
export interface Activity {
  type: string
  title?: string
  startedAt: string
  /** The local date. */
  date: string
  durationMin: number
  distanceKm?: number
  pacePerKm?: string
  avgHr?: number
  maxHr?: number
  elevationM?: number
  splits?: Split[]
}

const MAX_MINUTES = 48 * 60
const MAX_KM = 1000
const EARLIEST = Date.UTC(2000, 0, 1)
/** No distance is useful for these types. */
const IN_PLACE = ['strength', 'yoga', 'hiit']
/** Strava writes numbers in GPX files. */
const STRAVA_TYPES: Record<string, string> = { 1: 'cycling', 4: 'walk', 9: 'run', 10: 'walk' }

const round = (value: number, digits = 0) => Math.round(value * 10 ** digits) / 10 ** digits

/** Full words only: "Crunches" is not a run, and "motorcycling" is not cycling. */
const SPORT_WORDS: [RegExp, string][] = [
  [/\b(runs?|running|jog|jogging)\b/i, 'run'],
  [/\b(walks?|walking|hikes?|hiking)\b/i, 'walk'],
  [/\b(rides?|e?bikes?|e?biking|cycling|bicycling|spin|spinning)\b/i, 'cycling'],
  [/\b(swims?|swimming)\b/i, 'swim'],
  [/\b(strength|weights?|weightlifting|gym)\b/i, 'strength'],
  [/\b(yoga|mobility|stretching)\b/i, 'yoga'],
  [/\bhiit\b/i, 'hiit'],
]
/** These say nothing about the sport. */
const GENERIC = /^\s*((generic|other|unknown|uncategorized|default)\s*)*$/i

/** Maps a sport such as "trail_running" or "WeightTraining" to a workout type. The title counts only if the file states no sport. */
export function sportType(sport: string, title = ''): string {
  const text = GENERIC.test(sport) ? title : sport
  const words = text.replace(/([a-z])([A-Z])/g, '$1 $2').replaceAll('_', ' ')
  return STRAVA_TYPES[sport] ?? SPORT_WORDS.find(([pattern]) => pattern.test(words))?.[1] ?? 'other'
}

function cleanTitle(title: unknown): string | undefined {
  if (typeof title !== 'string') return undefined
  return title.replace(/[\s\p{Cc}]+/gu, ' ').trim().slice(0, 100).toWellFormed() || undefined
}

const heartRate = (value: number | undefined) => (value && value >= 25 && value <= 250 ? Math.round(value) : undefined)

/** The totals of the file come first. The points give only what the file does not state. */
export function toActivity(raw: RawActivity, timezone: string): Activity {
  const type = sportType(raw.sport, raw.title)
  // The splits use the same time as the total.
  const withStops = Boolean(raw.sec && !raw.movingSec)
  const trace = readTrace(raw.segments, type === 'run' || type === 'walk' ? 12 : 40, withStops)
  // Some files have points for only a part of the activity.
  const complete = trace.meters >= 0.9 * (raw.meters ?? 0) && trace.meters <= MAX_KM * 1000
  const start = raw.start ?? trace.start
  if (!start) throw new ImportError('This activity has no time.')
  const inPlace = IN_PLACE.includes(type)
  const meters = inPlace ? 0 : raw.meters || trace.meters
  const activity = {
    type,
    title: raw.title,
    startedAt: new Date(start * 1000).toISOString(),
    durationMin: ((!inPlace && raw.movingSec) || raw.sec || trace.sec) / 60,
    distanceKm: round(meters / 1000, 2) || undefined,
    avgHr: heartRate(raw.avgHr ?? trace.avgHr),
    maxHr: heartRate(raw.maxHr || trace.maxHr),
    elevationM: inPlace ? undefined : raw.ascent ?? (complete ? trace.ascent : undefined),
  }
  const checked = checkActivity(activity, timezone)
  const splits = type === 'run' && complete ? kmSplits(trace.steps) : []
  return splits.length ? { ...checked, splits } : checked
}

const inRange = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && value >= min && value <= max

function optional(value: unknown, name: string, min: number, max: number, digits = 0): number | undefined {
  if (value == null) return undefined
  if (!inRange(value, min, max)) throw new ImportError(`The ${name} of this activity is not possible.`)
  return round(value, digits)
}

function checkSplits(value: unknown): Split[] | undefined {
  if (value == null) return undefined
  const valid =
    Array.isArray(value) &&
    value.length <= MAX_KM &&
    value.every((s) => inRange(s?.km, 0.01, 1) && inRange(s.sec, 0, MAX_MINUTES * 60) && (s.hr == null || inRange(s.hr, 25, 250)))
  if (!valid) throw new ImportError('The splits of this activity are not correct.')
  return value.length
    ? value.map(({ km, sec, hr }) => ({ km: round(km, 2), sec: Math.round(sec), ...(hr != null && { hr: Math.round(hr) }) }))
    : undefined
}

/** Reads an activity that can come from the browser. It keeps only the known fields. Throws an ImportError. */
export function checkActivity(input: Record<string, unknown>, timezone: string): Activity {
  const { type, startedAt, durationMin } = input
  if (typeof type !== 'string' || !WORKOUT_TYPES.includes(type)) throw new ImportError('This activity has an unknown type.')
  const start = typeof startedAt === 'string' ? Date.parse(startedAt) : NaN
  if (!(start >= EARLIEST)) throw new ImportError('The start time of this activity is not correct.')
  if (start > Date.now()) throw new ImportError('This activity is in the future.')
  if (typeof durationMin !== 'number' || !(durationMin >= 1)) throw new ImportError('This activity is shorter than 1 minute.')
  if (durationMin > MAX_MINUTES) throw new ImportError('This activity is longer than 48 hours.')
  const minutes = round(durationMin, 1)
  const distanceKm = optional(input.distanceKm, 'distance', 0, MAX_KM, 2) || undefined
  return {
    type,
    title: cleanTitle(input.title),
    startedAt: new Date(start).toISOString(),
    date: dateIn(timezone, new Date(start)),
    durationMin: minutes,
    distanceKm,
    pacePerKm: distanceKm ? formatPace(minutes, distanceKm) : undefined,
    avgHr: optional(input.avgHr, 'heart rate', 25, 250),
    maxHr: optional(input.maxHr, 'heart rate', 25, 250),
    elevationM: optional(input.elevationM, 'elevation gain', 0, 30_000),
    splits: checkSplits(input.splits),
  }
}
