import { Decoder, Stream } from '@garmin/fitsdk'
import { ImportError, type Point, type RawActivity } from './raw'

const seconds = (date: unknown) => (date instanceof Date ? date.getTime() / 1000 : undefined)
const degrees = (semicircles: number | undefined) => (semicircles === undefined ? undefined : (semicircles * 180) / 2 ** 31)
const words = (value: unknown) => String(value ?? '').replace(/([a-z])([A-Z])/g, '$1 $2')

export const isFit = (data: Uint8Array) => String.fromCharCode(...data.subarray(8, 12)) === '.FIT'

/** One activity for each session. A triathlon has several. */
export function parseFit(data: Uint8Array): RawActivity[] {
  const { messages, errors } = new Decoder(Stream.fromByteArray(data)).read()
  const kind = messages.fileIdMesgs?.[0]?.type
  if (kind !== undefined && kind !== 'activity') throw new ImportError(`This FIT file is not an activity. Its type is "${words(kind)}".`)
  // The session is at the end of the file, so an incomplete file has none.
  const sessions = (messages.sessionMesgs ?? []).filter((s) => s.sport !== 'transition')
  if (!sessions.length) {
    throw new ImportError(errors.length ? 'This FIT file is damaged or not complete.' : 'This FIT file has no activity.')
  }

  const points = (messages.recordMesgs ?? []).flatMap((r): Point[] => {
    const time = seconds(r.timestamp)
    if (!time) return []
    const position = { lat: degrees(r.positionLat), lon: degrees(r.positionLong) }
    return [{ time, ...position, dist: r.distance, ele: r.enhancedAltitude ?? r.altitude, hr: r.heartRate }]
  })
  return sessions.map((s): RawActivity => {
    const start = seconds(s.startTime)
    const end = start && start + (s.totalElapsedTime ?? s.totalTimerTime ?? 0)
    return {
      sport: `${words(s.subSport)} ${words(s.sport)}`,
      title: sessions.length === 1 ? messages.workoutMesgs?.[0]?.wktName : undefined,
      start,
      sec: s.totalTimerTime,
      movingSec: s.totalMovingTime,
      meters: s.totalDistance,
      avgHr: s.avgHeartRate,
      maxHr: s.maxHeartRate,
      ascent: s.totalAscent,
      segments: [start && end ? points.filter((p) => p.time >= start && p.time <= end) : []],
    }
  })
}
