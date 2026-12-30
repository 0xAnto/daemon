import type { Split } from '../domain/workout'
import type { Point } from './raw'

interface Step {
  sec: number
  meters: number
  hr?: number
}

/** Slower than this, in m/s, is a pause. */
const PAUSE_SPEED = 0.4
/** The device records no points in a pause, so a pause of the timer is a gap that is longer than this, in seconds. */
const TIMER_GAP = 10
/** Seconds on each side of a step that show if the user moves. One step of 1 s is too noisy. */
const PAUSE_WINDOW = 5
/** After this number of jumps in sequence, the new position is the correct one. */
const MAX_JUMPS = 5
/** Seconds between two points. More points give no better result, and the windows would make them slow. */
const MIN_INTERVAL = 0.5
/** Seconds on each side of a point for the mean height. */
const ELEVATION_WINDOW = 10
/** A climb must be this high, in meters, to count. */
const MIN_CLIMB = 2
/** A last split shorter than this, in meters, is measurement noise. */
const MIN_SPLIT = 50

function haversine(a: Point, b: Point): number {
  const rad = Math.PI / 180
  const h =
    Math.sin(((b.lat! - a.lat!) * rad) / 2) ** 2 +
    Math.cos(a.lat! * rad) * Math.cos(b.lat! * rad) * Math.sin(((b.lon! - a.lon!) * rad) / 2) ** 2
  return 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h)))
}

const measured = (a: Point, b: Point) => Math.max(0, b.dist! - a.dist!)

/** The parts of a segment without bad positions. `maxSpeed` is in m/s. */
function withoutJumps(points: Point[], maxSpeed: number): Point[][] {
  const parts: Point[][] = [[]]
  let jumps = 0
  for (const point of points) {
    const last = parts.at(-1)!.at(-1)
    if (last && haversine(last, point) / (point.time - last.time) > maxSpeed) {
      if (++jumps < MAX_JUMPS) continue
      parts.push([])
    }
    jumps = 0
    parts.at(-1)!.push(point)
  }
  return parts
}

function movingSteps(points: Point[], distance: (a: Point, b: Point) => number, withStops: boolean): Step[] {
  const steps: Step[] = []
  for (let i = 0; i + 1 < points.length; i++) {
    const [from, to] = [points[i], points[i + 1]]
    let [first, last] = [i, i + 1]
    if (to.time - from.time <= TIMER_GAP) {
      while (first > 0 && from.time - points[first - 1].time <= PAUSE_WINDOW) first--
      while (last + 1 < points.length && points[last + 1].time - to.time <= PAUSE_WINDOW) last++
    }
    // The farthest point, not the last one: a runner who turns around does not pause.
    let farthest = 0
    for (let k = first + 1; k <= last; k++) farthest = Math.max(farthest, distance(points[first], points[k]))
    const still = farthest / (points[last].time - points[first].time) < PAUSE_SPEED
    if (still && !(withStops && to.time - from.time <= TIMER_GAP)) continue
    steps.push({ sec: to.time - from.time, meters: distance(from, to), hr: to.hr ?? from.hr })
  }
  return steps
}

function averageHr(steps: Step[]): number | undefined {
  let sec = 0
  let sum = 0
  for (const step of steps) {
    if (!step.hr) continue
    sec += step.sec
    sum += step.hr * step.sec
  }
  return sec ? sum / sec : undefined
}

export function kmSplits(steps: Step[]): Split[] {
  const splits: Split[] = []
  let current: Step[] = []
  let meters = 0
  const close = () => {
    const hr = averageHr(current)
    const sec = Math.round(current.reduce((sum, s) => sum + s.sec, 0))
    splits.push({ km: Math.round(meters / 10) / 100, sec, ...(hr && { hr: Math.round(hr) }) })
    current = []
    meters = 0
  }
  for (const step of steps) {
    let rest = step
    while (meters + rest.meters >= 1000) {
      const part = (1000 - meters) / rest.meters
      current.push({ ...rest, sec: rest.sec * part })
      meters = 1000
      close()
      rest = { ...rest, sec: rest.sec * (1 - part), meters: rest.meters * (1 - part) }
    }
    current.push(rest)
    meters += rest.meters
  }
  if (meters >= MIN_SPLIT) close()
  return splits
}

function climb(points: Point[]): number {
  let gain = 0
  let low = Infinity
  let [first, end, sum] = [0, 0, 0]
  for (const { time } of points) {
    while (end < points.length && points[end].time <= time + ELEVATION_WINDOW) sum += points[end++].ele!
    while (points[first].time < time - ELEVATION_WINDOW) sum -= points[first++].ele!
    const height = sum / (end - first)
    if (height - low >= MIN_CLIMB) {
      gain += height - low
      low = height
    } else low = Math.min(low, height)
  }
  return gain
}

/**
 * What the points show. Pauses do not count in the steps.
 * `withStops` counts the time that the user stood still while the timer ran.
 */
export function readTrace(segments: Point[][], maxSpeed: number, withStops: boolean) {
  let last = -Infinity
  const ordered = segments.map((segment) => segment.filter((p) => p.time >= last + MIN_INTERVAL && ((last = p.time), true)))
  const all = ordered.flat()

  let steps: Step[]
  if (all.some((p) => p.dist !== undefined)) {
    // The device continues its distance after a pause, so the segments are one line.
    steps = movingSteps(all.filter((p) => p.dist !== undefined), measured, withStops)
  } else if (all.some((p) => p.lat !== undefined && p.lon !== undefined)) {
    steps = ordered
      .flatMap((segment) => withoutJumps(segment.filter((p) => p.lat !== undefined && p.lon !== undefined), maxSpeed))
      .flatMap((part) => movingSteps(part, haversine, withStops))
  } else {
    steps = ordered.flatMap((s) => s.slice(1).map((p, i) => ({ sec: p.time - s[i].time, meters: 0, hr: p.hr })))
  }

  const heights = ordered.map((s) => s.filter((p) => p.ele !== undefined)).filter((s) => s.length)
  return {
    start: all[0]?.time as number | undefined,
    steps,
    sec: steps.reduce((sum, s) => sum + s.sec, 0),
    meters: steps.reduce((sum, s) => sum + s.meters, 0),
    avgHr: averageHr(steps),
    maxHr: all.reduce((max, p) => Math.max(max, p.hr ?? 0), 0) || undefined,
    ascent: heights.length ? heights.reduce((sum, s) => sum + climb(s), 0) : undefined,
  }
}
