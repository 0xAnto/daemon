import { Moon } from 'lucide-react'
import { cn } from 'cn'
import { Status, TypeIcon } from '@/components/session-parts'
import { capitalize, formatDay, parseDate } from '@/lib/format'
import { sessionTargets, weekDates } from '@/lib/plan'
import type { PlanView, PlanWeek } from '@/types'

/** One week in one row, only to read. */
export function WeekStrip({ plan, week }: { plan: PlanView; week: PlanWeek }) {
  return (
    <div className="@container">
      <ol className="grid grid-cols-7 gap-1">
        {weekDates(week).map((date) => {
          const sessions = week.sessions.filter((s) => s.date === date && s.status !== 'rest')
          const isToday = date === plan.today
          return (
            <li key={date} className={cn('flex min-w-0 flex-col items-center gap-1 rounded-lg px-0.5 py-1.5', isToday && 'bg-muted')}>
              <span className="text-xs text-muted-foreground" aria-hidden>
                {formatDay(date, { weekday: 'short', month: undefined, day: undefined })}
              </span>
              <span className={cn('text-xs font-medium tabular-nums', isToday && 'underline underline-offset-4')} aria-hidden>
                {parseDate(date).getDate()}
              </span>
              <span className="sr-only">
                {formatDay(date, { weekday: 'long' })}
                {isToday && ', today'}
                {sessions.length === 0 && ': rest'}
              </span>
              {sessions.length === 0 && (
                <span className="flex size-8 items-center justify-center text-muted-foreground">
                  <Moon className="size-3.5" aria-hidden />
                </span>
              )}
              {sessions.map((session) => (
                <div key={session.id} className="flex w-full flex-col items-center gap-1" title={session.description}>
                  <TypeIcon type={session.type} className="size-8" />
                  <span className="sr-only">{capitalize(session.type)}</span>
                  <span className="w-full text-center text-xs text-pretty tabular-nums">
                    {sessionTargets({ distanceKm: session.distanceKm, durationMin: session.distanceKm ? undefined : session.durationMin })}
                  </span>
                  {(session.status === 'done' || session.status === 'missed') && (
                    <Status status={session.status} className="text-xs text-muted-foreground @max-lg:*:data-label:sr-only" />
                  )}
                </div>
              ))}
            </li>
          )
        })}
      </ol>
    </div>
  )
}
