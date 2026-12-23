import { useRef } from 'react'
import { Check, CircleAlert, ShieldQuestion, X } from 'lucide-react'
import { PlanPreview } from '@/components/plan/plan-preview'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Spinner } from '@/components/ui/spinner'
import { formatDay } from '@/lib/format'
import type { ApprovalItem } from '@/types'

const resolved = {
  approved: { Icon: Check, text: 'Approved' },
  rejected: { Icon: X, text: 'Rejected. Nothing changed.' },
  failed: { Icon: CircleAlert, text: 'Approved, but the action failed.' },
  stale: { Icon: CircleAlert, text: 'This request already has a decision.' },
}

interface ApprovalCardProps {
  approval: ApprovalItem
  /** True until the reply ends. */
  disabled: boolean
  onDecide: (decision: 'approve' | 'reject') => void
}

export function ApprovalCard({ approval, disabled, onDecide }: ApprovalCardProps) {
  const card = useRef<HTMLDivElement>(null)
  const { status, error, toolName } = approval
  const summary = approval.summary.replace(/\b\d{4}-\d{2}-\d{2}\b/g, (date) => formatDay(date, { year: 'numeric' }))

  const decide = (decision: 'approve' | 'reject') => {
    // The buttons go away. Keep the keyboard focus in the card.
    card.current?.focus()
    onDecide(decision)
  }

  if (status !== 'pending' && status !== 'working') {
    const { Icon, text } = resolved[status]
    return (
      <Card ref={card} size="sm" tabIndex={-1} className="outline-none">
        <CardHeader>
          <CardTitle>{summary}</CardTitle>
          <CardDescription role="status" className="flex items-center gap-2">
            <Icon className="size-4 shrink-0" />
            {text}
          </CardDescription>
        </CardHeader>
      </Card>
    )
  }

  return (
    <Card ref={card} size="sm" tabIndex={-1} className="outline-none">
      <CardHeader>
        <CardDescription className="flex items-center gap-2">
          <ShieldQuestion className="size-4 shrink-0" />
          The coach needs your approval
        </CardDescription>
        <CardTitle>{summary}</CardTitle>
      </CardHeader>
      {(error || toolName === 'save_training_plan') && (
        <CardContent className="empty:hidden">
          {toolName === 'save_training_plan' && <PlanPreview approvalId={approval.id} />}
          {error && (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          )}
        </CardContent>
      )}
      <CardFooter className="gap-2">
        {status === 'working' ? (
          <span role="status" className="flex min-h-9 items-center gap-2 text-muted-foreground">
            <Spinner /> Sending your decision
          </span>
        ) : (
          <>
            <Button disabled={disabled} onClick={() => decide('approve')}>Approve</Button>
            <Button variant="outline" disabled={disabled} onClick={() => decide('reject')}>
              Reject
            </Button>
          </>
        )}
      </CardFooter>
    </Card>
  )
}
