import { Link } from 'react-router-dom'
import { WeekStrip } from '@/components/plan/week-strip'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { api } from '@/lib/api'
import { openWeek, weekLabel, weekRange } from '@/lib/plan'
import { useQuery } from '@/lib/use-query'

/** The current week of the live plan, under a reply of the coach. */
export function WeekCard() {
  const { data: plan } = useQuery('plan', api.getPlan)
  const week = plan && openWeek(plan)
  if (!week) return null
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>
          <h3>{plan.name}</h3>
        </CardTitle>
        <CardDescription>
          {weekLabel(plan)} · {weekRange(week)}
        </CardDescription>
        <CardAction>
          <Button asChild variant="ghost" size="sm">
            <Link to="/plan">Open plan</Link>
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="px-2">
        <WeekStrip plan={plan} week={week} />
      </CardContent>
    </Card>
  )
}
