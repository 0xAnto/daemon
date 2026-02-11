import { useMemo } from 'react'
import clsx from 'clsx'
import {
  Calendar,
  Users,
  CheckSquare,
  Bell,
  Dumbbell,
  UtensilsCrossed,
  Circle,
} from 'lucide-react'

interface TimelineEvent {
  id: string
  title: string
  start_time: string
  end_time: string
  type?: 'meeting' | 'task' | 'reminder' | 'workout' | 'meal' | 'other'
  location?: string
  color?: string
}

interface DayTimelineProps {
  title?: string
  date?: string
  events: TimelineEvent[]
  className?: string
}

const typeConfig: Record<
  string,
  { icon: typeof Calendar; color: string; bg: string; border: string }
> = {
  meeting: {
    icon: Users,
    color: 'text-cyan-400',
    bg: 'bg-cyan-500/10',
    border: 'border-cyan-500/30',
  },
  task: {
    icon: CheckSquare,
    color: 'text-emerald-400',
    bg: 'bg-emerald-500/10',
    border: 'border-emerald-500/30',
  },
  reminder: {
    icon: Bell,
    color: 'text-amber-400',
    bg: 'bg-amber-500/10',
    border: 'border-amber-500/30',
  },
  workout: {
    icon: Dumbbell,
    color: 'text-rose-400',
    bg: 'bg-rose-500/10',
    border: 'border-rose-500/30',
  },
  meal: {
    icon: UtensilsCrossed,
    color: 'text-orange-400',
    bg: 'bg-orange-500/10',
    border: 'border-orange-500/30',
  },
  other: {
    icon: Circle,
    color: 'text-zinc-400',
    bg: 'bg-zinc-500/10',
    border: 'border-zinc-500/30',
  },
}

function parseTime(timeStr: string): number {
  const [h, m] = timeStr.split(':').map(Number)
  return h * 60 + (m || 0)
}

function formatDateHeader(dateStr?: string): string {
  if (!dateStr) {
    return new Date().toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
    })
  }
  return new Date(dateStr).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  })
}

function getCurrentTimeMinutes(): number {
  const now = new Date()
  return now.getHours() * 60 + now.getMinutes()
}

export function DayTimeline({
  title = "Today's Schedule",
  date,
  events,
  className,
}: DayTimelineProps) {
  const isEmpty = !events || events.length === 0

  const sortedEvents = useMemo(
    () => [...events].sort((a, b) => parseTime(a.start_time) - parseTime(b.start_time)),
    [events],
  )

  // Determine time range for the timeline
  const { startHour, endHour } = useMemo(() => {
    if (isEmpty) return { startHour: 8, endHour: 18 }
    const times = events.flatMap((e) => [parseTime(e.start_time), parseTime(e.end_time)])
    const minTime = Math.min(...times)
    const maxTime = Math.max(...times)
    return {
      startHour: Math.max(0, Math.floor(minTime / 60) - 1),
      endHour: Math.min(24, Math.ceil(maxTime / 60) + 1),
    }
  }, [events, isEmpty])

  const totalMinutes = (endHour - startHour) * 60
  const currentTimeMinutes = getCurrentTimeMinutes()
  const showCurrentTime =
    currentTimeMinutes >= startHour * 60 && currentTimeMinutes <= endHour * 60

  const hours = Array.from({ length: endHour - startHour }, (_, i) => startHour + i)

  return (
    <div
      className={clsx(
        'bg-zinc-900 border border-zinc-800 rounded-xl p-5',
        className,
      )}
    >
      <div className="flex items-center justify-between mb-1">
        <h3 className="text-sm font-medium text-zinc-300">{title}</h3>
        <span className="text-xs text-zinc-500">
          {sortedEvents.length} event{sortedEvents.length !== 1 ? 's' : ''}
        </span>
      </div>
      <p className="text-xs text-zinc-500 mb-4">{formatDateHeader(date)}</p>

      {isEmpty ? (
        <div className="flex flex-col items-center justify-center py-10 text-center">
          <Calendar size={28} className="text-zinc-600 mb-3" />
          <p className="text-sm text-zinc-400">No events today</p>
          <p className="text-xs text-zinc-500 mt-1">
            Your schedule is clear.
          </p>
        </div>
      ) : (
        <div className="relative" style={{ minHeight: totalMinutes * 0.7 }}>
          {/* Time markers */}
          {hours.map((hour) => {
            const top = ((hour - startHour) * 60 / totalMinutes) * 100
            return (
              <div
                key={hour}
                className="absolute left-0 right-0 flex items-start"
                style={{ top: `${top}%` }}
              >
                <span className="text-[10px] text-zinc-500 w-10 shrink-0 tabular-nums -mt-1.5">
                  {hour === 0
                    ? '12 AM'
                    : hour < 12
                      ? `${hour} AM`
                      : hour === 12
                        ? '12 PM'
                        : `${hour - 12} PM`}
                </span>
                <div className="flex-1 border-t border-zinc-800/60 mt-0" />
              </div>
            )
          })}

          {/* Current time indicator */}
          {showCurrentTime && (
            <div
              className="absolute left-8 right-0 flex items-center z-20"
              style={{
                top: `${((currentTimeMinutes - startHour * 60) / totalMinutes) * 100}%`,
              }}
            >
              <div className="w-2 h-2 rounded-full bg-red-500 -ml-1" />
              <div className="flex-1 border-t-2 border-red-500" />
            </div>
          )}

          {/* Event blocks */}
          {sortedEvents.map((event) => {
            const config = typeConfig[event.type || 'other'] || typeConfig.other
            const Icon = config.icon
            const eventStart = parseTime(event.start_time)
            const eventEnd = parseTime(event.end_time)
            const top = ((eventStart - startHour * 60) / totalMinutes) * 100
            const height = Math.max(
              ((eventEnd - eventStart) / totalMinutes) * 100,
              4,
            )

            return (
              <div
                key={event.id}
                className={clsx(
                  'absolute left-12 right-0 rounded-lg border px-3 py-2 z-10',
                  'transition-all duration-200 hover:scale-[1.01]',
                  config.bg,
                  config.border,
                )}
                style={{
                  top: `${top}%`,
                  minHeight: `${height}%`,
                  ...(event.color ? { borderColor: event.color } : {}),
                }}
              >
                <div className="flex items-start gap-2">
                  <Icon
                    size={13}
                    className={clsx(config.color, 'mt-0.5 shrink-0')}
                    style={event.color ? { color: event.color } : undefined}
                  />
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <span className="text-xs font-medium text-zinc-200 truncate">
                      {event.title}
                    </span>
                    <span className="text-[10px] text-zinc-400">
                      {event.start_time} - {event.end_time}
                    </span>
                    {event.location && (
                      <span className="text-[10px] text-zinc-500 truncate">
                        {event.location}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
