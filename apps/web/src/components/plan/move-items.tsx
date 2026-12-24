import { Star, TriangleAlert } from 'lucide-react'
import { DropdownMenuItem, DropdownMenuLabel } from '@/components/ui/dropdown-menu'
import { formatDay } from '@/lib/format'
import { moveSession } from '@/lib/plan-actions'
import type { PlanSession, PlanView } from '@/types'

export const canComplete = (plan: PlanView, { status, date }: PlanSession) =>
  (status === 'today' || status === 'missed') && date <= plan.today

/** Menu items for the days that a session can move to. */
export function MoveItems({ plan, session, onMove }: { plan: PlanView; session: PlanSession; onMove?: () => void }) {
  return (
    <>
      <DropdownMenuLabel>Move to</DropdownMenuLabel>
      {(plan.moves[session.id] ?? []).map(({ day, date, warnings, best }) => (
        <DropdownMenuItem
          key={day}
          className="items-start"
          onSelect={() => {
            onMove?.()
            void moveSession(plan, session, day)
          }}
        >
          <span className="grid gap-0.5">
            <span className="flex items-center gap-2">
              {day}
              <span className="text-muted-foreground">{formatDay(date)}</span>
              {best && <BestDay />}
            </span>
            {warnings.map((warning) => (
              <Warning key={warning}>{warning}</Warning>
            ))}
          </span>
        </DropdownMenuItem>
      ))}
    </>
  )
}

export function BestDay() {
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap">
      <Star className="size-3! fill-current text-done!" aria-hidden /> Best day
    </span>
  )
}

export function Warning({ children }: { children: string }) {
  return (
    <span className="flex items-start gap-1 text-xs text-pretty">
      <TriangleAlert className="mt-0.5 size-3! shrink-0 text-warning!" aria-hidden />
      <span>{children}</span>
    </span>
  )
}
