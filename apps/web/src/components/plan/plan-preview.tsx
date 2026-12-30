import type { ReactNode } from 'react'
import { ArrowRight } from 'lucide-react'
import { ChangeList, WeekDistance } from '@/components/plan/change-list'
import { WeekBars } from '@/components/plan/week-bars'
import { WeekStrip } from '@/components/plan/week-strip'
import { Skeleton } from '@/components/ui/skeleton'
import { api } from '@/lib/api'
import { formatDay, formatNumber, plural } from '@/lib/format'
import { planMetric } from '@/lib/plan'
import { useQuery } from '@/lib/use-query'
import type { ApprovalPlan, PlanView } from '@/types'

function range(values: number[], unit = ''): string {
  if (values.length === 0) return '–'
  const [min, max] = [Math.min(...values), Math.max(...values)]
  return `${min === max ? formatNumber(min) : `${formatNumber(min)} to ${formatNumber(max)}`}${unit}`
}

/** The start week can be shorter, so that it does not count here. */
const fullWeeks = ({ schedule }: PlanView) => (schedule.length > 1 ? schedule.slice(1) : schedule).map((w) => w.load)

function facts(plan: PlanView): Record<string, string> {
  const loads = fullWeeks(plan)
  const total = plan.schedule.reduce((sum, w) => sum + w.load.plannedKm, 0)
  return {
    Start: formatDay(plan.startDate, { weekday: 'short' }),
    Length: plural(plan.weeks, 'week'),
    'Sessions each week': range(loads.map((l) => l.sessions)),
    'Distance each week': total > 0 ? range(loads.map((l) => l.plannedKm), ' km') : '–',
    'Total distance': total > 0 ? `${formatNumber(total)} km` : '–',
  }
}

/** The plan that waits for approval, compared to the current plan. Shows the fallback if the server cannot build it. */
export function PlanPreview({ approvalId, fallback }: { approvalId: string; fallback?: ReactNode }) {
  const { data, error } = useQuery(`approval-plan:${approvalId}`, () => api.getApprovalPlan(approvalId))
  if (!data) return error ? fallback : <Skeleton className="h-48" />

  if (data.kind === 'adjust') return <WeekPreview plan={data} />

  const { current, proposed } = data
  const before = current && facts(current)
  const rows = Object.entries(facts(proposed)).filter(([label, value]) => value !== '–' || (before && before[label] !== '–'))
  const [firstWeek] = proposed.schedule

  return (
    <div className="flex flex-col gap-4">
      <table className="w-full text-sm tabular-nums">
        <thead className="text-left text-xs text-muted-foreground">
          <tr>
            <th className="font-normal">
              <span className="sr-only">Value</span>
            </th>
            {before && <th className="py-1 pr-3 font-normal">Now</th>}
            <th className="py-1 font-normal">New plan</th>
          </tr>
        </thead>
        <tbody className="divide-y border-y">
          {rows.map(([label, value]) => {
            const isSame = before?.[label] === value
            return (
              <tr key={label}>
                <th className="py-1.5 pr-3 text-left font-normal text-muted-foreground">{label}</th>
                {before && <td className="pr-3 text-muted-foreground">{before[label]}</td>}
                <td className={isSame ? 'text-muted-foreground' : 'font-medium'}>
                  {before && !isSame && <ArrowRight className="mr-1 inline size-3.5 text-muted-foreground" aria-label="changes to" />}
                  {isSame ? 'Same' : value}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <section className="grid gap-1">
        <h4 className="text-xs text-muted-foreground">{planMetric(proposed).label} planned for each week</h4>
        <WeekBars plan={proposed} />
      </section>
      {firstWeek && (
        <section className="grid gap-1">
          <h4 className="text-xs text-muted-foreground">First week{firstWeek.focus && `: ${firstWeek.focus}`}</h4>
          <WeekStrip plan={proposed} week={firstWeek} />
        </section>
      )}
    </div>
  )
}

function WeekPreview({ plan: { week, reason, changes, current, proposed } }: { plan: Extract<ApprovalPlan, { kind: 'adjust' }> }) {
  const distance = (plan: PlanView | null) => plan?.schedule.find((w) => w.week === week)?.load.plannedKm ?? 0
  return (
    <div className="flex flex-col gap-3">
      {reason && <p className="text-pretty text-muted-foreground">{reason}</p>}
      <WeekDistance label={`Distance in week ${week}`} before={distance(current)} after={distance(proposed)} />
      <ChangeList changes={changes.map((change) => (change.reason === reason ? { ...change, reason: '' } : change))} />
    </div>
  )
}
