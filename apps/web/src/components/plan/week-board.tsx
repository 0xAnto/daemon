import { useLayoutEffect, useRef, useState, type DragEvent } from 'react'
import { Check, Info, MoreHorizontal, Moon } from 'lucide-react'
import { cn } from 'cn'
import { AskItem } from '@/components/coach/ask'
import { BestDay, MoveItems, Warning, canComplete } from '@/components/plan/move-items'
import { usePlan } from '@/components/plan/plan-context'
import { Effort, Status, TypeIcon, actualResult } from '@/components/session-parts'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { formatDay, formatMinutes, parseDate } from '@/lib/format'
import { DAYS, sessionTargets, sessionTitle, weekDates } from '@/lib/plan'
import { moveSession, usePlanChange } from '@/lib/plan-actions'
import { prefersReducedMotion } from '@/lib/use-media'
import type { PlanSession, PlanWeek } from '@/types'

const focusCard = (id: string) => document.getElementById(`session-${id}`)?.focus()

/** Seven columns, or a list of days if there is not enough space. */
export function WeekBoard({ week }: { week: PlanWeek }) {
  const { plan } = usePlan()
  const [dragged, setDragged] = useState<PlanSession>()
  const grid = useRef<HTMLOListElement>(null)
  const dropped = useRef<string>(undefined)
  useSlide(grid, dropped)

  return (
    <div className="@container/board">
      <ol ref={grid} className="flex flex-col gap-2 board:grid board:grid-cols-7">
        {weekDates(week).map((date, i) => (
          <DayColumn
            key={date}
            date={date}
            sessions={week.sessions.filter((s) => s.date === date)}
            dragged={dragged}
            onDrag={setDragged}
            onDrop={() => {
              if (!dragged) return
              dropped.current = dragged.id
              setDragged(undefined)
              void moveSession(plan, dragged, DAYS[i])
            }}
          />
        ))}
      </ol>
    </div>
  )
}

/** A session that changes its day slides from its old place. A dropped card is already there. */
function useSlide(grid: React.RefObject<HTMLOListElement | null>, dropped: React.RefObject<string | undefined>) {
  const places = useRef(new Map<string, { date?: string; x: number; y: number }>())
  useLayoutEffect(() => {
    const origin = grid.current!.getBoundingClientRect()
    for (const card of grid.current!.querySelectorAll<HTMLElement>('[data-session]')) {
      const { session: id = '', date } = card.dataset
      const rect = card.getBoundingClientRect()
      const place = { date, x: rect.x - origin.x, y: rect.y - origin.y }
      const old = places.current.get(id)
      if (old && old.date !== date) {
        if (dropped.current === id) dropped.current = undefined
        else if (!prefersReducedMotion()) {
          card.animate([{ transform: `translate(${old.x - place.x}px, ${old.y - place.y}px)` }, { transform: 'none' }], {
            duration: 400,
            easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
          })
        }
      }
      places.current.set(id, place)
    }
  })
}

interface DayColumnProps {
  date: string
  sessions: PlanSession[]
  dragged?: PlanSession
  onDrag: (session?: PlanSession) => void
  onDrop: () => void
}

function DayColumn({ date, sessions, dragged, onDrag, onDrop }: DayColumnProps) {
  const { plan } = usePlan()
  const [isOver, setIsOver] = useState(false)
  const training = sessions.filter((s) => s.status !== 'rest')
  const rest = sessions.find((s) => s.status === 'rest')
  const isToday = date === plan.today
  const isSource = dragged?.date === date
  const move = dragged && plan.moves[dragged.id]?.find((m) => m.date === date)

  const onDragOver = (event: DragEvent) => {
    if (!move) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
    setIsOver(true)
  }

  return (
    <li
      aria-current={isToday ? 'date' : undefined}
      className={cn(
        'flex min-w-0 gap-3 rounded-lg transition-[background-color,opacity] board:min-h-52 board:flex-col board:gap-2 board:bg-muted/50 board:p-1.5',
        isToday && 'board:bg-primary/8 dark:board:bg-primary/25',
        dragged && !move && !isSource && 'opacity-40',
        move && 'outline-1 outline-foreground/30 outline-dashed board:-outline-offset-1',
        move && isOver && 'bg-accent outline-2 outline-foreground outline-solid board:bg-accent',
      )}
      onDragOver={onDragOver}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setIsOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setIsOver(false)
        if (move) onDrop()
      }}
    >
      <h3
        className={cn(
          'flex w-9 shrink-0 flex-col items-center gap-0.5 pt-1.5 text-xs board:w-auto board:flex-row board:justify-between board:px-1 board:pt-0.5',
          !isToday && 'text-muted-foreground',
        )}
      >
        <span aria-hidden>{formatDay(date, { weekday: 'short', month: undefined, day: undefined })}</span>
        <span
          aria-hidden
          className={cn(
            'flex size-6 items-center justify-center rounded-full text-sm font-medium text-foreground tabular-nums board:text-xs',
            isToday && 'bg-primary text-primary-foreground',
          )}
        >
          {parseDate(date).getDate()}
        </span>
        <span className="sr-only">
          {formatDay(date, { weekday: 'long' })}
          {isToday && ', today'}
        </span>
      </h3>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        {training.map((session) => (
          <SessionCard key={session.id} session={session} onDrag={onDrag} />
        ))}
        {training.length === 0 && !move && <Rest note={rest?.description} isToday={isToday} isBeforeStart={date < plan.startDate} />}
        {dragged && !isSource && (
          <div className="flex flex-col gap-1 p-1.5 text-xs">
            {!move && 'Not possible'}
            {move?.best && <BestDay />}
            {move && !move.best && move.warnings.length === 0 && 'Move here'}
            {move?.warnings.map((warning) => <Warning key={warning}>{warning}</Warning>)}
          </div>
        )}
      </div>
    </li>
  )
}

function Rest({ note, isToday, isBeforeStart }: { note?: string; isToday: boolean; isBeforeStart: boolean }) {
  const detail = note && !/^rest( day)?\.?$/i.test(note.trim()) ? note : undefined
  return (
    <p
      className={cn(
        'flex min-h-13 items-center gap-1.5 text-xs board:min-h-0 board:flex-col board:items-start board:p-1.5',
        !isToday && 'text-muted-foreground',
      )}
    >
      <span className="flex items-center gap-1.5">
        {!isBeforeStart && <Moon className="size-3.5" aria-hidden />}
        {isBeforeStart ? 'Before the plan' : 'Rest'}
      </span>
      {detail && <span className="line-clamp-3">{detail}</span>}
    </p>
  )
}

function SessionCard({ session, onDrag }: { session: PlanSession; onDrag: (session?: PlanSession) => void }) {
  const { plan, marked, openSession } = usePlan()
  const change = usePlanChange()
  const { id, type, status, intensity } = session
  const canMove = (plan.moves[id]?.length ?? 0) > 0
  const isChanged = change?.sessionIds.includes(id)
  const actual = actualResult(session)
  const targets = sessionTargets(actual ?? session) || sessionTargets(session)
  const title = sessionTitle(session)

  return (
    <article
      data-session={id}
      data-date={session.date}
      draggable={canMove}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move'
        e.dataTransfer.setData('text/plain', title)
        // Chrome stops the drag if the page changes in this event.
        setTimeout(() => onDrag(session))
      }}
      onDragEnd={() => onDrag(undefined)}
      className={cn(
        'group/session relative flex min-w-0 items-center gap-3 rounded-lg bg-card p-2 text-sm shadow-xs ring-1 ring-foreground/10 transition-shadow hover:ring-foreground/30 board:flex-col board:items-stretch board:gap-1.5',
        canMove && 'cursor-grab active:cursor-grabbing',
        status === 'missed' && 'bg-transparent shadow-none ring-foreground/15 dark:bg-transparent',
        (isChanged || marked.includes(id)) && 'ring-2 ring-foreground hover:ring-foreground',
        isChanged && 'ring-done hover:ring-done',
      )}
    >
      <TypeIcon type={type} className={cn('size-9 board:size-7', status === 'missed' && 'opacity-60')} />
      <div className="grid min-w-0 flex-1 gap-1">
        <button
          id={`session-${id}`}
          type="button"
          onClick={() => openSession(session)}
          className={cn(
            'min-w-0 text-left leading-snug font-medium text-pretty wrap-anywhere after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none! focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-foreground',
            status === 'missed' && 'text-muted-foreground',
          )}
        >
          <span className="line-clamp-2 board:line-clamp-3">{title}</span>
        </button>
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground tabular-nums">
          {targets && <span className="font-medium text-foreground">{targets}</span>}
          {status !== 'done' && <Effort intensity={intensity} />}
          {(status === 'done' || status === 'missed') && <Status status={status} />}
          {actual?.pace && <span className="board:hidden">{actual.pace}</span>}
        </div>
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            className="z-10 board:absolute board:top-1 board:right-1 pointer-fine:board:size-7"
            aria-label={`Options for ${title}`}
          >
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <SessionMenu session={session} />
      </DropdownMenu>
    </article>
  )
}

function SessionMenu({ session }: { session: PlanSession }) {
  const { plan, openSession } = usePlan()
  const next = useRef<'card' | 'elsewhere'>(undefined)
  return (
    <DropdownMenuContent
      align="end"
      className="w-64"
      onCloseAutoFocus={(e) => {
        // A move puts the card in a different column, so that its menu button is new.
        if (next.current) e.preventDefault()
        if (next.current === 'card') focusCard(session.id)
        next.current = undefined
      }}
    >
      <DropdownMenuItem onSelect={() => openSession(session)}>
        <Info />
        Details
      </DropdownMenuItem>
      {canComplete(plan, session) && (
        <DropdownMenuItem onSelect={() => openSession(session, 'complete')}>
          <Check />
          Mark as done
        </DropdownMenuItem>
      )}
      <AskItem prompt={askAbout(session)} onSelect={() => (next.current = 'elsewhere')} />
      {plan.moves[session.id]?.length > 0 && (
        <>
          <DropdownMenuSeparator />
          <MoveItems plan={plan} session={session} onMove={() => (next.current = 'card')} />
        </>
      )}
    </DropdownMenuContent>
  )
}

export function askAbout(session: PlanSession): string {
  const day = formatDay(session.date, { weekday: 'long' })
  return `About my session "${sessionTitle(session)}" on ${day}: `
}

/** The numbers of one week. */
export function WeekNumbers({ week, className }: { week: PlanWeek; className?: string }) {
  const { sessions, done, plannedKm, doneKm, doneMin } = week.load
  const numbers = [
    { label: 'Sessions', value: String(done), of: String(sessions) },
    plannedKm > 0 && { label: 'Distance', value: doneKm.toLocaleString(), of: `${plannedKm.toLocaleString()} km` },
    { label: 'Active time', value: formatMinutes(doneMin) },
  ].filter((n) => n !== false)
  return (
    <dl className={cn('flex flex-wrap gap-x-6 gap-y-2', className)}>
      {numbers.map(({ label, value, of }) => (
        <div key={label} className="flex flex-col-reverse">
          <dt className="text-xs text-muted-foreground">{label}</dt>
          <dd className="text-sm text-muted-foreground tabular-nums">
            <span className="text-lg leading-tight font-semibold text-foreground">{value}</span>
            {of && ` of ${of}`}
          </dd>
        </div>
      ))}
    </dl>
  )
}
