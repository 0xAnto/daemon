import { CircleCheck, CircleSlash, CircleX, LoaderCircle, type LucideIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import type { AgentRun } from '@/types'

const statuses: Record<
  AgentRun['status'],
  { label: string; Icon: LucideIcon; variant: 'secondary' | 'outline'; iconClass?: string }
> = {
  running: { label: 'Running', Icon: LoaderCircle, variant: 'secondary' },
  completed: { label: 'Completed', Icon: CircleCheck, variant: 'outline' },
  failed: { label: 'Failed', Icon: CircleX, variant: 'outline', iconClass: 'text-destructive' },
  cancelled: { label: 'Cancelled', Icon: CircleSlash, variant: 'outline' },
}

export function RunStatus({ status }: { status: AgentRun['status'] }) {
  const { label, Icon, variant, iconClass } = statuses[status]
  return (
    <Badge variant={variant}>
      <Icon className={iconClass} /> {label}
    </Badge>
  )
}
