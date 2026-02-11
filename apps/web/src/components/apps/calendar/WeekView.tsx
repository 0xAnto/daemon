import clsx from 'clsx'
import { Calendar } from 'lucide-react'

interface WeekEvent {
  title: string
  time?: string
  type?: string
  color?: string
}

interface WeekDay {
  date: string
  day_name: string
  events: WeekEvent[]
  is_today?: boolean
}

interface WeekViewProps {
  title?: string
  start_date?: string
  days: WeekDay[]
  className?: string
}

const typeColors: Record<string, string> = {
  meeting: 'bg-cyan-500/20 text-cyan-400 border-cyan-500/30',
  task: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30',
  reminder: 'bg-amber-500/20 text-amber-400 border-amber-500/30',
  workout: 'bg-rose-500/20 text-rose-400 border-rose-500/30',
  meal: 'bg-orange-500/20 text-orange-400 border-orange-500/30',
  other: 'bg-zinc-500/20 text-zinc-400 border-zinc-500/30',
}

function getDayNumber(dateStr: string): string {
  return new Date(dateStr).getDate().toString()
}

export function WeekView({
  title = 'This Week',
  days,
  className,
}: WeekViewProps) {
  const isEmpty = !days || days.length === 0

  return (
    <div
      className={clsx(
        'bg-zinc-900 border border-zinc-800 rounded-xl p-5',
        className,
      )}
    >
      <h3 className="text-sm font-medium text-zinc-300 mb-4">{title}</h3>

      {isEmpty ? (
        <div className="flex flex-col items-center justify-center py-10 text-center">
          <Calendar size={28} className="text-zinc-600 mb-3" />
          <p className="text-sm text-zinc-400">No week data</p>
          <p className="text-xs text-zinc-500 mt-1">
            Week view will appear once events are loaded.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-7 gap-1.5">
          {days.map((day, i) => (
            <div
              key={i}
              className={clsx(
                'flex flex-col rounded-lg p-2 min-h-[120px] transition-colors',
                day.is_today
                  ? 'bg-cyan-500/5 border border-cyan-500/20'
                  : 'bg-zinc-800/30 border border-transparent',
              )}
            >
              {/* Day header */}
              <div className="flex flex-col items-center gap-0.5 mb-2">
                <span
                  className={clsx(
                    'text-[10px] font-medium uppercase tracking-wider',
                    day.is_today ? 'text-cyan-400' : 'text-zinc-500',
                  )}
                >
                  {day.day_name}
                </span>
                <span
                  className={clsx(
                    'text-sm font-bold tabular-nums w-7 h-7 flex items-center justify-center rounded-full',
                    day.is_today
                      ? 'bg-cyan-500 text-zinc-950'
                      : 'text-zinc-300',
                  )}
                >
                  {getDayNumber(day.date)}
                </span>
              </div>

              {/* Events */}
              <div className="flex flex-col gap-1 flex-1">
                {day.events.slice(0, 3).map((event, j) => {
                  const colorClass =
                    event.type
                      ? (typeColors[event.type] ?? typeColors.other)
                      : typeColors.other

                  return (
                    <div
                      key={j}
                      className={clsx(
                        'rounded px-1.5 py-1 text-[10px] leading-tight truncate border',
                        colorClass,
                      )}
                      style={event.color ? { borderColor: event.color, color: event.color } : undefined}
                      title={`${event.time ? event.time + ' ' : ''}${event.title}`}
                    >
                      {event.time && (
                        <span className="font-medium">{event.time} </span>
                      )}
                      {event.title}
                    </div>
                  )
                })}
                {day.events.length > 3 && (
                  <span className="text-[10px] text-zinc-500 text-center">
                    +{day.events.length - 3} more
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
