export interface Point {
  /** Unix time in seconds. */
  time: number
  lat?: number
  lon?: number
  ele?: number
  hr?: number
  /** Total distance at this point in meters, if the device measured it. */
  dist?: number
}

/** One activity as the file gives it. The totals are absent if the file does not state them. */
export interface RawActivity {
  sport: string
  title?: string
  /** Unix time in seconds. */
  start?: number
  sec?: number
  /** `sec` without the time that the user stood still. */
  movingSec?: number
  meters?: number
  avgHr?: number
  maxHr?: number
  ascent?: number
  /** A pause can start a new segment. */
  segments: Point[][]
}

/** The message is for the user. */
export class ImportError extends Error {}
