import { useEffect, useId, useState } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { AskButton } from '@/components/coach/ask'
import { ErrorState, LoadingState, Page } from '@/components/page'
import { ChangeStrip } from '@/components/plan/change-strip'
import { CoachNotes } from '@/components/plan/coach-notes'
import { FirstRun } from '@/components/plan/first-run'
import { PlanProvider } from '@/components/plan/plan-context'
import { PlanProgress } from '@/components/plan/plan-progress'
import { WeekBars, WeekBarsLegend } from '@/components/plan/week-bars'
import { WeekBoard, WeekNumbers } from '@/components/plan/week-board'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { api } from '@/lib/api'
import { formatDay, plural } from '@/lib/format'
import { openWeek, planMetric, weekRange } from '@/lib/plan'
import { usePlanChange } from '@/lib/plan-actions'
import { useQuery } from '@/lib/use-query'
import type { PlanView } from '@/types'

export default function Plan() {
  const { data: plan, error, reload } = useQuery('plan', api.getPlan)

  return (
    <Page
      title="Plan"
      actions={
        plan && (
          <AskButton size="sm" prompt="Change my training plan: ">
            Change plan
          </AskButton>
        )
      }
    >
      {plan === undefined &&
        (error ? <ErrorState title="Could not load the plan" error={error} onRetry={reload} /> : <LoadingState className="h-48" />)}
      {plan === null && <FirstRun />}
      {plan && (
        <PlanProvider key={plan.id} plan={plan}>
          <PlanHeader plan={plan} />
          <Schedule plan={plan} />
        </PlanProvider>
      )}
    </Page>
  )
}

function PlanHeader({ plan }: { plan: PlanView }) {
  return (
    <section aria-label="Plan summary" className="@container">
      <div className="grid gap-x-12 gap-y-4 @3xl:grid-cols-[3fr_2fr]">
        <div className="min-w-0">
          <h2 className="text-2xl leading-tight font-semibold text-balance">{plan.name}</h2>
          <p className="mt-1 text-pretty text-muted-foreground">{plan.goal}</p>
          {plan.notes && (
            <Collapsible className="mt-1 text-sm">
              <CollapsibleTrigger className="group flex min-h-8 items-center gap-1 rounded-md font-medium pointer-coarse:min-h-11">
                Notes for this plan
                <ChevronDown className="size-4 transition-transform group-data-[state=open]:rotate-180" />
              </CollapsibleTrigger>
              <CollapsibleContent>
                <p className="max-w-prose whitespace-pre-line text-pretty text-muted-foreground">{plan.notes}</p>
              </CollapsibleContent>
            </Collapsible>
          )}
        </div>
        <div className="grid content-start gap-1 text-sm">
          <PlanProgress plan={plan} />
          <p className="text-muted-foreground">
            {plural(plan.weeks, 'week')} from {formatDay(plan.startDate, { year: 'numeric' })}
          </p>
        </div>
      </div>
    </section>
  )
}

function Schedule({ plan }: { plan: PlanView }) {
  const change = usePlanChange()
  const panelId = useId()
  const start = openWeek(plan)
  const [selected, setSelected] = useState(start?.week)
  const index = plan.schedule.findIndex((w) => w.week === selected)
  const week = plan.schedule[index] ?? start

  useEffect(() => {
    if (change?.week) setSelected(change.week)
  }, [change])

  if (!week || !start) return <p className="text-muted-foreground">This plan has no weeks. Ask the coach to repair it.</p>

  const step = (offset: number) => setSelected(plan.schedule[index + offset]?.week ?? selected)
  const isCurrent = week.week === plan.currentWeek
  return (
    <>
      {plan.schedule.length > 1 && (
        <section aria-labelledby="overview" className="flex flex-col gap-2 rounded-xl bg-card p-4 shadow-xs ring-1 ring-foreground/10">
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
            <h2 id="overview" className="text-sm font-medium">
              {planMetric(plan).label} each week
            </h2>
            <WeekBarsLegend plan={plan} />
          </div>
          <WeekBars plan={plan} selected={week.week} onSelect={setSelected} panelId={panelId} />
        </section>
      )}

      <section id={panelId} role={plan.schedule.length > 1 ? 'tabpanel' : undefined} aria-labelledby="week" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="flex items-center gap-2">
            <Button variant="outline" size="icon-sm" aria-label="Previous week" disabled={index <= 0} onClick={() => step(-1)}>
              <ChevronLeft />
            </Button>
            <Button variant="outline" size="icon-sm" aria-label="Next week" disabled={index >= plan.schedule.length - 1} onClick={() => step(1)}>
              <ChevronRight />
            </Button>
            <div className="ml-1 min-w-0" aria-live="polite">
              <h2 id="week" className="text-base leading-tight font-semibold">
                Week {week.week}
                {isCurrent && ', this week'}
              </h2>
              <p className="text-sm text-pretty text-muted-foreground">{[weekRange(week), week.focus].filter(Boolean).join(' · ')}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
            {week !== start && (
              <Button variant="outline" size="sm" onClick={() => setSelected(start.week)}>
                {start.week === plan.currentWeek ? 'This week' : `Week ${start.week}`}
              </Button>
            )}
            {week.week <= plan.currentWeek && <ReviewLink key={week.week} week={week.week} />}
            <WeekNumbers week={week} />
          </div>
        </div>
        <ChangeStrip />
        <WeekBoard key={week.week} week={week} />
      </section>

      <CoachNotes notes={plan.insights} onShow={setSelected} />
    </>
  )
}

/** Shown for a week that has a review. */
function ReviewLink({ week }: { week: number }) {
  const { data: review } = useQuery(`review:${week}`, () => api.getReview({ week }))
  if (!review) return null
  return (
    <Button asChild variant={review.status === 'open' ? 'default' : 'outline'} size="sm">
      <Link to={`/plan/review/${week}`}>Week {week} review</Link>
    </Button>
  )
}
