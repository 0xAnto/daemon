import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { AskButton } from '@/components/coach/ask'
import { PlanProvider } from '@/components/plan/plan-context'
import { PlanProgress } from '@/components/plan/plan-progress'
import { TodayLines } from '@/components/plan/today-hero'
import { WeekBars, WeekBarsLegend } from '@/components/plan/week-bars'
import { WeekStrip } from '@/components/plan/week-strip'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { openWeek, planMetric } from '@/lib/plan'
import type { PlanView } from '@/types'

interface PlanCardProps {
  title?: string
  plan?: PlanView | null
}

function PlanCard({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{title}</h2>
        </CardTitle>
        <CardDescription>{description}</CardDescription>
        <CardAction>
          <Button asChild variant="ghost" size="sm">
            <Link to="/plan">Open plan</Link>
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  )
}

const noPlan = (title: string) => (
  <PlanCard title={title} description="You have no training plan. The coach can make one for your goal.">
    <AskButton variant="default" className="self-start" prompt="Make a training plan for me. My goal is ">
      Make a plan
    </AskButton>
  </PlanCard>
)

export function TodaySession({ title = 'Today', plan }: PlanCardProps) {
  if (plan === undefined) return null
  if (plan === null) return noPlan(title)
  return (
    <PlanProvider plan={plan}>
      <PlanCard title={title} description={plan.name}>
        <TodayLines />
      </PlanCard>
    </PlanProvider>
  )
}

export function TrainingPlanView({ title = 'Training plan', plan }: PlanCardProps) {
  if (plan === undefined) return null
  if (plan === null) return noPlan(title)
  const week = openWeek(plan)
  return (
    <PlanCard title={title} description={plan.name}>
      <PlanProgress plan={plan} />
      <div className="mt-2 flex flex-wrap justify-between gap-x-6 gap-y-1">
        <h3 className="text-muted-foreground">{planMetric(plan).label} each week</h3>
        <WeekBarsLegend plan={plan} />
      </div>
      <WeekBars plan={plan} />
      {week && <WeekStrip plan={plan} week={week} />}
    </PlanCard>
  )
}
