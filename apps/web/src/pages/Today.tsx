import { Link } from 'react-router-dom'
import { cn } from 'cn'
import { WorkoutLog } from '@/components/dashboard/workout-log'
import { ImportButton } from '@/components/import/import-provider'
import { ErrorState, LoadingState, Page } from '@/components/page'
import { ChangeStrip } from '@/components/plan/change-strip'
import { CoachNotes } from '@/components/plan/coach-notes'
import { FirstRun } from '@/components/plan/first-run'
import { PlanProvider } from '@/components/plan/plan-context'
import { ReviewCard } from '@/components/plan/review-card'
import { TodayHero } from '@/components/plan/today-hero'
import { WeekBoard, WeekNumbers } from '@/components/plan/week-board'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api'
import { formatDay, plural } from '@/lib/format'
import { openWeek, weekLabel } from '@/lib/plan'
import { useQuery } from '@/lib/use-query'
import type { PlanView } from '@/types'

/** The board must stay on the first screen. */
const MAX_NOTES = 2

export default function Today() {
  const { data: plan, error, reload } = useQuery('plan', api.getPlan)
  return (
    <Page title="Today" detail={formatDay(new Date(), { weekday: 'long' })} actions={<ImportButton />}>
      {plan === undefined &&
        (error ? <ErrorState title="Could not load your plan" error={error} onRetry={reload} /> : <LoadingState rows={2} className="h-56" />)}
      {plan === null && <NoPlan />}
      {plan && (
        <PlanProvider plan={plan}>
          <PlannedDay plan={plan} />
        </PlanProvider>
      )}
    </Page>
  )
}

function PlannedDay({ plan }: { plan: PlanView }) {
  const week = openWeek(plan)
  const isCurrent = week?.week === plan.currentWeek
  const notes = plan.insights.filter((note) => note.week === week?.week).slice(0, MAX_NOTES)
  const more = plan.insights.length - notes.length
  return (
    <>
      <ReviewCard />
      <div className="@container">
        <div className={cn('grid gap-4', notes.length > 0 && '@4xl:grid-cols-[3fr_2fr]')}>
          <TodayHero />
          <CoachNotes notes={notes} className="@4xl:[&_ul]:grid-cols-1">
            {more > 0 && (
              <Link to="/plan" className="mx-3 mb-2 self-start text-sm pointer-coarse:py-3 text-muted-foreground underline underline-offset-4 hover:text-foreground">
                {plural(more, 'more note')} on the plan page
              </Link>
            )}
          </CoachNotes>
        </div>
      </div>
      {week && (
        <section aria-labelledby="week" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <div className="flex-1">
              <h2 id="week" className="text-base font-semibold">
                {isCurrent ? 'This week' : `Week ${week.week}`}
              </h2>
              <p className="text-sm text-muted-foreground">
                {[weekLabel(plan), week.focus].filter(Boolean).join(' · ')}
              </p>
            </div>
            <WeekNumbers week={week} className="max-sm:order-last max-sm:basis-full" />
            <Button asChild variant="outline" size="sm">
              <Link to="/plan">Full plan</Link>
            </Button>
          </div>
          <ChangeStrip week={week.week} />
          <WeekBoard week={week} />
        </section>
      )}
    </>
  )
}

function NoPlan() {
  const { data: workouts } = useQuery('workouts', api.getWorkouts)
  return (
    <>
      <FirstRun />
      {workouts && workouts.length > 0 && <WorkoutLog workouts={workouts} max_items={5} />}
    </>
  )
}
