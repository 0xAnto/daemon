import clsx from 'clsx'
import {
  CalendarDays,
  Users,
  CheckSquare,
  Bell,
  Dumbbell,
  UtensilsCrossed,
  Circle,
  Clock,
} from 'lucide-react'

interface UpcomingEvent {
  id: string
  title: string
  date: string
  time?: string
  type?: string
  relative_time?: string
}

interface UpcomingEventsProps {
  title?: string
  events: UpcomingEvent[]
  max_items?: number
  className?: string
}

const typeIcons: Record<string, typeof CalendarDays> = {
  meeting: Users,
  task: CheckSquare,
  reminder: Bell,
  workout: Dumbbell,
  meal: UtensilsCrossed,
  other: Circle,
}

const typeColors: Record<string, string> = {
  meeting: 'text-cyan-400 bg-cyan-500/10',
  task: 'text-emerald-400 bg-emerald-500/10',
  reminder: 'text-amber-400 bg-amber-500/10',
  workout: 'text-rose-400 bg-rose-500/10',
  meal: 'text-orange-400 bg-orange-500/10',
  other: 'text-zinc-400 bg-zinc-500/10',
}

function formatEventDate(dateStr: string): string {
  const date = new Date(dateStr)
  const now = new Date()
  const tomorrow = new Date(now)
  tomorrow.setDate(tomorrow.getDate() + 1)

  if (date.toDateString() === now.toDateString()) return 'Today'
  if (date.toDateString() === tomorrow.toDateString()) return 'Tomorrow'

  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  })
}

export function UpcomingEvents({
  title = 'Upcoming',
  events,
  max_items,
  className,
}: UpcomingEventsProps) {
  const isEmpty = !events || events.length === 0
  const displayEvents = max_items ? events.slice(0, max_items) : events

  return (
    <div
      className={clsx(
        'bg-zinc-900 border border-zinc-800 rounded-xl p-5',
        className,
      )}
    >
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-medium text-zinc-300">{title}</h3>
        {!isEmpty && (
          <span className="text-xs text-zinc-500 tabular-nums">
            {events.length} event{events.length !== 1 ? 's' : ''}
          </span>
        )}
      </div>

      {isEmpty ? (
        <div className="flex flex-col items-center justify-center py-10 text-center">
          <CalendarDays size={28} className="text-zinc-600 mb-3" />
          <p className="text-sm text-zinc-400">No upcoming events</p>
          <p className="text-xs text-zinc-500 mt-1">
            Your schedule is open.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-1">
          {displayEvents.map((event, i) => {
            const Icon = typeIcons[event.type || 'other'] || typeIcons.other
            const colorClass = typeColors[event.type || 'other'] || typeColors.other

            return (
              <div
                key={event.id}
                className={clsx(
                  'flex items-center gap-3 p-2.5 rounded-lg',
                  'transition-colors hover:bg-zinc-800/50',
                  i < displayEvents.length - 1 && 'border-b border-zinc-800/50',
                )}
              >
                <div className={clsx('rounded-lg p-2 shrink-0', colorClass)}>
                  <Icon size={14} />
                </div>

                <div className="flex flex-col gap-0.5 flex-1 min-w-0">
                  <span className="text-xs font-medium text-zinc-200 truncate">
                    {event.title}
                  </span>
                  <div className="flex items-center gap-2 text-[10px] text-zinc-500">
                    <span>{formatEventDate(event.date)}</span>
                    {event.time && (
                      <>
                        <span>·</span>
                        <span>{event.time}</span>
                      </>
                    )}
                  </div>
                </div>

                {event.relative_time && (
                  <div className="flex items-center gap-1 shrink-0">
                    <Clock size={11} className="text-cyan-400" />
                    <span className="text-[10px] text-cyan-400 font-medium">
                      {event.relative_time}
                    </span>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
