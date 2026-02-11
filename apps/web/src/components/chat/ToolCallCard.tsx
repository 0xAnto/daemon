import { useState } from 'react'
import { ChevronDown, ChevronRight, Wrench, CheckCircle2, Loader2 } from 'lucide-react'
import clsx from 'clsx'
import type { ToolCallInfo } from '@/types'

interface ToolCallCardProps {
  toolCall: ToolCallInfo
}

export function ToolCallCard({ toolCall }: ToolCallCardProps) {
  const [expanded, setExpanded] = useState(false)
  const isCalling = toolCall.status === 'calling'

  return (
    <div className="my-2 rounded-lg border border-zinc-700/50 bg-zinc-800/50 overflow-hidden">
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex w-full items-center gap-2 px-3 py-2 text-sm text-zinc-300 hover:bg-zinc-700/30 transition-colors"
      >
        {isCalling ? (
          <Loader2 className="h-3.5 w-3.5 text-daemon-400 animate-spin shrink-0" />
        ) : (
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
        )}
        <Wrench className="h-3.5 w-3.5 text-zinc-500 shrink-0" />
        <span className="font-mono text-xs text-daemon-300">{toolCall.name}</span>
        <span className="text-zinc-500 text-xs ml-auto">
          {isCalling ? 'Calling...' : 'Complete'}
        </span>
        {expanded ? (
          <ChevronDown className="h-3.5 w-3.5 text-zinc-500" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 text-zinc-500" />
        )}
      </button>

      {expanded && (
        <div className="border-t border-zinc-700/50 px-3 py-2 space-y-2">
          {toolCall.args !== undefined && (
            <div>
              <p className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 mb-1">
                Arguments
              </p>
              <pre className="text-xs font-mono text-zinc-400 bg-zinc-900/50 rounded p-2 overflow-x-auto">
                {typeof toolCall.args === 'string'
                  ? toolCall.args
                  : JSON.stringify(toolCall.args, null, 2)}
              </pre>
            </div>
          )}

          {toolCall.result !== undefined && (
            <div>
              <p className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 mb-1">
                Result
              </p>
              <pre
                className={clsx(
                  'text-xs font-mono rounded p-2 overflow-x-auto max-h-48 overflow-y-auto',
                  'bg-zinc-900/50 text-emerald-300/80'
                )}
              >
                {typeof toolCall.result === 'string'
                  ? toolCall.result
                  : JSON.stringify(toolCall.result, null, 2)}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
