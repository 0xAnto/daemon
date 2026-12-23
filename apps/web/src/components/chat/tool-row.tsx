import { Link } from 'react-router-dom'
import { Check, ChevronRight, CircleAlert, Hourglass } from 'lucide-react'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Spinner } from '@/components/ui/spinner'
import { JsonBlock } from '@/components/json-block'
import { toolLabel } from '@/lib/tools'
import type { ToolCall } from '@/types'

const icons = {
  running: <Spinner className="size-4" />,
  done: <Check className="size-4" />,
  failed: <CircleAlert className="size-4 text-destructive" />,
  waiting: <Hourglass className="size-4" />,
}

export function ToolRow({ call }: { call: ToolCall }) {
  const label = toolLabel(call.name, call.status)
  const icon = icons[call.status]
  const hasDetails = call.args !== undefined || call.result !== undefined

  if (!hasDetails) {
    return (
      <div className="flex min-h-8 items-center gap-2 text-sm text-muted-foreground">
        {icon}
        {label}
      </div>
    )
  }

  return (
    <Collapsible>
      <div className="flex flex-wrap items-center gap-x-3 text-sm">
        <CollapsibleTrigger className="group flex min-h-8 items-center gap-2 rounded-md text-muted-foreground hover:text-foreground pointer-coarse:min-h-11">
          {icon}
          {label}
          <ChevronRight className="size-4 transition-transform group-data-[state=open]:rotate-90" />
        </CollapsibleTrigger>
        {call.name === 'update_ui' && call.status === 'done' && (
          <Link to="/progress" className="font-medium underline underline-offset-4">
            Open Progress
          </Link>
        )}
      </div>
      <CollapsibleContent className="grid gap-3 pt-1 pb-2 pl-6">
        {call.args !== undefined && <JsonBlock label="Input" value={call.args} />}
        {call.result !== undefined && <JsonBlock label="Result" value={call.result} />}
      </CollapsibleContent>
    </Collapsible>
  )
}
