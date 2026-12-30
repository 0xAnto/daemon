import { SaxesParser } from 'saxes'
import { ImportError, type Point, type RawActivity } from './raw'

const MAX_DEPTH = 50

interface Handler {
  open(name: string, attributes: Record<string, string>): void
  close(name: string, parent: string, text: string): void
}

const number = (text: string | undefined) => (text?.trim() && Number.isFinite(Number(text)) ? Number(text) : undefined)

/** Unix time in seconds. A time without a zone is UTC, as GPX and TCX define it. */
function time(text: string | undefined): number | undefined {
  if (!text) return undefined
  const ms = Date.parse(/(Z|[+-]\d\d:?\d\d)$/i.test(text) ? text : `${text}Z`)
  return Number.isNaN(ms) ? undefined : ms / 1000
}

/** One activity for each GPX track or TCX activity. */
export function parseXml(xml: string): RawActivity[] {
  const activities: RawActivity[] = []
  // saxes does not read entity definitions, and an unknown entity is an error.
  const parser = new SaxesParser()
  const stack: string[] = []
  let handler: Handler | undefined
  let text = ''

  parser.on('opentag', ({ name, attributes }) => {
    const local = name.slice(name.indexOf(':') + 1)
    if (!stack.length) {
      if (local === 'gpx') handler = gpx(activities)
      else if (local === 'TrainingCenterDatabase') handler = tcx(activities)
      else throw new ImportError('This is not a FIT, GPX, or TCX file.')
    }
    if (stack.push(local) > MAX_DEPTH) throw new ImportError('This file has too many levels.')
    text = ''
    handler?.open(local, attributes)
  })
  const addText = (chunk: string) => {
    text += chunk
  }
  parser.on('text', addText)
  parser.on('cdata', addText)
  parser.on('closetag', () => {
    const name = stack.pop() ?? ''
    handler?.close(name, stack.at(-1) ?? '', text.trim())
    text = ''
  })

  try {
    parser.write(xml).close()
  } catch (err) {
    if (err instanceof ImportError) throw err
    throw new ImportError('This file is damaged or not complete.')
  }
  if (!activities.length) throw new ImportError('This file has no recorded activity.')
  return activities
}

function gpx(activities: RawActivity[]): Handler {
  let track: RawActivity | undefined
  let point: Partial<Point> | undefined
  return {
    open(name, { lat, lon }) {
      if (name === 'trk') activities.push((track = { sport: '', segments: [] }))
      if (name === 'trkseg') track?.segments.push([])
      if (name === 'trkpt') point = { lat: number(lat), lon: number(lon) }
    },
    close(name, parent, text) {
      if (track && parent === 'trk' && name === 'name') track.title = text
      if (track && parent === 'trk' && name === 'type') track.sport = text
      if (!point) return
      if (parent === 'trkpt' && name === 'time') point.time = time(text)
      if (parent === 'trkpt' && name === 'ele') point.ele = number(text)
      if (name === 'hr' || name === 'heartrate') point.hr = number(text)
      if (name === 'trkpt') {
        if (point.time !== undefined) track?.segments.at(-1)?.push(point as Point)
        point = undefined
      }
    },
  }
}

function tcx(activities: RawActivity[]): Handler {
  let activity: RawActivity | undefined
  let point: Partial<Point> | undefined
  let lap: { sec?: number; avgHr?: number } = {}
  let hrTime = 0
  let hrSum = 0
  return {
    open(name, attributes) {
      if (name === 'Activity') {
        activities.push((activity = { sport: attributes.Sport ?? '', segments: [] }))
        hrTime = hrSum = 0
      }
      if (!activity) return
      if (name === 'Lap') {
        lap = {}
        activity.start ??= time(attributes.StartTime)
      }
      if (name === 'Track') activity.segments.push([])
      if (name === 'Trackpoint') point = {}
    },
    close(name, parent, text) {
      if (!activity) return
      if (name === 'Activity') activity = undefined
      else if (parent === 'Activity' && name === 'Notes') activity.title = text
      else if (point) {
        if (name === 'Time') point.time = time(text)
        if (name === 'LatitudeDegrees') point.lat = number(text)
        if (name === 'LongitudeDegrees') point.lon = number(text)
        if (name === 'AltitudeMeters') point.ele = number(text)
        if (name === 'DistanceMeters') point.dist = number(text)
        if (parent === 'HeartRateBpm') point.hr = number(text)
        if (name === 'Trackpoint') {
          if (point.time !== undefined) activity.segments.at(-1)?.push(point as Point)
          point = undefined
        }
      } else if (parent === 'Lap') {
        if (name === 'TotalTimeSeconds') activity.sec = (activity.sec ?? 0) + (lap.sec = number(text) ?? 0)
        if (name === 'DistanceMeters') activity.meters = (activity.meters ?? 0) + (number(text) ?? 0)
      } else if (parent === 'AverageHeartRateBpm') lap.avgHr = number(text)
      else if (parent === 'MaximumHeartRateBpm') activity.maxHr = Math.max(activity.maxHr ?? 0, number(text) ?? 0)
      else if (name === 'Lap' && lap.avgHr && lap.sec) {
        hrTime += lap.sec
        hrSum += lap.avgHr * lap.sec
        activity.avgHr = hrSum / hrTime
      }
    },
  }
}
