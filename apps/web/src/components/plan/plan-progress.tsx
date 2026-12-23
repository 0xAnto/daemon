import { Progress } from '@/components/ui/progress'
import { plural } from '@/lib/format'
import { weekLabel } from '@/lib/plan'
import type { PlanView } from '@/types'

export function PlanProgress({ plan }: { plan: PlanView }) {
  const { completed, planned } = plan
  const percent = planned > 0 ? Math.round((completed / planned) * 100) : 0
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap justify-between gap-x-4">
        <span className="font-medium">{weekLabel(plan)}</span>
        <span className="text-muted-foreground">
          {planned > 0 ? `${completed} of ${plural(planned, 'session')} done so far` : 'No sessions due yet'}
        </span>
      </div>
      <Progress
        value={percent}
        aria-label="Sessions done"
        className="*:data-[slot=progress-indicator]:bg-done"
      />
    </div>
  )
}
