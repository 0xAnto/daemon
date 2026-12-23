import { useEffect, useRef } from 'react'
import { cn } from 'cn'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { formatNumber, plural } from '@/lib/format'
import { planMetric, sessionsWithoutDistance, type Metric } from '@/lib/plan'
import type { PlanView, PlanWeek } from '@/types'

interface WeekBarsProps {
  plan: PlanView
  /** With `onSelect`, the bars are tabs that open a week. */
  selected?: number
  onSelect?: (week: number) => void
  panelId?: string
}

/** One bar for each week: planned, and done inside it. */
export function WeekBars({ plan, selected, onSelect, panelId }: WeekBarsProps) {
  const metric = planMetric(plan)
  const uncounted = sessionsWithoutDistance(plan)
  const { schedule } = plan
  const size = ({ load }: PlanWeek) => Math.max(metric.planned(load), metric.done(load))
  const max = Math.max(...schedule.map(size), 1)
  const peak = schedule.find((w) => size(w) === max)?.week
  const list = useRef<HTMLDivElement>(null)

  const isShown = useRef(false)
  useEffect(() => {
    list.current
      ?.querySelector('[aria-selected=true]')
      ?.scrollIntoView({ block: 'nearest', inline: isShown.current ? 'nearest' : 'center' })
    isShown.current = true
  }, [selected])

  const onKeyDown = (event: React.KeyboardEvent) => {
    const index = schedule.findIndex((w) => w.week === selected)
    const next = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: schedule.length - 1 }[event.key]
    if (next === undefined || !schedule[next]) return
    event.preventDefault()
    onSelect?.(schedule[next].week)
    list.current?.querySelectorAll<HTMLElement>('[role=tab]')[next].focus()
  }

  const isLong = schedule.length > 12
  const columns = {
    gridTemplateColumns: `repeat(${schedule.length}, minmax(var(--week-width), 1fr))`,
    '--week-width': isLong ? '1.25rem' : '0px',
  } as React.CSSProperties

  return (
    <div>
      <div className="-mx-1 overflow-x-auto px-1 pb-1">
        <div
          ref={list}
          className={cn('grid', isLong && onSelect && 'pointer-coarse:[--week-width:2.75rem]!')}
          style={columns}
          {...(onSelect ? { role: 'tablist', 'aria-label': `Weeks of the plan. ${metric.label}`, onKeyDown } : { role: 'list', 'aria-label': metric.label })}
        >
          {schedule.map((week) => {
            const isCurrent = week.week === plan.currentWeek
            const isSelected = week.week === selected
            const label = `Week ${week.week}${isCurrent ? ', current week' : ''}. ${week.focus}. ${amount(week, metric)}.`
            const bar = <Bar week={week} metric={metric} max={max} isCurrent={isCurrent} hasLabel={isSelected || week.week === peak} />
            if (!onSelect) {
              return (
                <div key={week.week} role="listitem">
                  <span className="sr-only">{label}</span>
                  {bar}
                </div>
              )
            }
            return (
              <Tooltip key={week.week}>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    aria-controls={panelId}
                    aria-label={label}
                    tabIndex={isSelected ? 0 : -1}
                    className={cn('group/bar cursor-pointer rounded-md transition-colors hover:bg-muted focus-visible:-outline-offset-2!', isSelected && 'bg-muted')}
                    onClick={() => onSelect(week.week)}
                  >
                    {bar}
                  </button>
                </TooltipTrigger>
                <TooltipContent className="grid gap-0.5">
                  <span className="font-medium">{amount(week, metric)}</span>
                  <span className="opacity-80">
                    Week {week.week}
                    {week.focus && `: ${week.focus}`}
                  </span>
                </TooltipContent>
              </Tooltip>
            )
          })}
        </div>
        <Phases plan={plan} columns={columns} />
      </div>
      {uncounted > 0 && (
        <p className="mt-2 text-xs text-muted-foreground">
          The distance does not include {plural(uncounted, 'session')} with a time and no distance.
        </p>
      )}
    </div>
  )
}

function amount({ load }: PlanWeek, { unit, planned, done }: Metric): string {
  const sessions = `${load.done} of ${load.sessions} sessions`
  return unit === 'sessions' ? sessions : `${formatNumber(done(load))} of ${formatNumber(planned(load))} ${unit}, ${sessions}`
}

interface BarProps {
  week: PlanWeek
  metric: Metric
  max: number
  isCurrent: boolean
  hasLabel: boolean
}

function Bar({ week, metric, max, isCurrent, hasLabel }: BarProps) {
  const planned = metric.planned(week.load)
  const done = metric.done(week.load)
  const height = (value: number) => `${(value / max) * 100}%`
  return (
    <div className="flex flex-col items-center gap-1.5 px-0.5 pt-1 pb-1.5" aria-hidden>
      <div className="flex h-28 w-full flex-col items-center justify-end in-data-[size=sm]:h-16">
        <span className={cn('text-xs leading-5 font-medium tabular-nums', !hasLabel && 'invisible')}>
          {formatNumber(Math.max(planned, done))}
        </span>
        <div className="relative min-h-0 w-full max-w-6 flex-1">
          <div className="absolute inset-x-0 bottom-0 rounded-t-sm bg-track" style={{ height: height(planned) }} />
          {done > 0 && (
            <div className="absolute inset-x-0 bottom-0 rounded-t-sm border-t-2 border-card bg-done bg-clip-padding" style={{ height: height(done) }} />
          )}
          {done > planned && planned > 0 && (
            <div className="absolute inset-x-0 h-0.5 bg-card" style={{ bottom: height(planned) }} />
          )}
        </div>
      </div>
      <span
        className={cn(
          'flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-xs text-muted-foreground tabular-nums',
          isCurrent && 'bg-primary font-medium text-primary-foreground',
        )}
      >
        {week.week}
      </span>
    </div>
  )
}

/** "Base building: first tempo" is a week of the phase "Base building". */
const phaseOf = ({ focus }: PlanWeek) => focus.split(/:| [-–—] /)[0].trim()

function Phases({ plan, columns }: { plan: PlanView; columns: React.CSSProperties }) {
  const phases: { name: string; span: number }[] = []
  for (const week of plan.schedule) {
    const name = phaseOf(week)
    const last = phases.at(-1)
    if (last?.name === name) last.span++
    else phases.push({ name, span: 1 })
  }
  if (!phases.some((p) => p.name)) return null
  return (
    <div className="grid" style={columns} aria-hidden>
      {phases.map(({ name, span }, i) => (
        <div key={i} className="min-w-0 px-0.5" style={{ gridColumn: `span ${span}` }} title={name}>
          <div className="border-t pt-1 pr-1.5 text-xs text-muted-foreground">
            <span className="line-clamp-2 leading-snug hyphens-auto">{span / plan.schedule.length >= 0.1 || span > 3 ? name : ''}</span>
          </div>
        </div>
      ))}
    </div>
  )
}

/** What the two colors mean, and the current week. */
export function WeekBarsLegend({ plan }: { plan: PlanView }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
      <li className="flex items-center gap-1.5">
        <span className="size-2.5 rounded-xs bg-done" /> Done
      </li>
      <li className="flex items-center gap-1.5">
        <span className="size-2.5 rounded-xs bg-track" /> Planned
      </li>
      {plan.currentWeek >= 1 && plan.currentWeek <= plan.weeks && (
        <li className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-primary" /> This week
        </li>
      )}
    </ul>
  )
}
