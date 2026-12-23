import { memo, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, CircleAlert, CircleStop, Copy, RotateCw, Workflow } from 'lucide-react'
import { ApprovalCard } from '@/components/chat/approval-card'
import { Markdown, SourceList } from '@/components/chat/markdown'
import { ToolRow } from '@/components/chat/tool-row'
import { WeekCard } from '@/components/plan/week-card'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { linkCitations } from '@/lib/citations'
import { formatTime } from '@/lib/format'
import type { ChatMessage, Source } from '@/types'

interface MessageProps {
  message: ChatMessage
  /** Shows the live week of the plan under the reply. */
  hasWeekCard: boolean
  /** Only for the last message. */
  onRetry?: () => void
  onDecide: (approvalId: string, decision: 'approve' | 'reject') => void
}

export const Message = memo(function Message({ message, hasWeekCard, onRetry, onDecide }: MessageProps) {
  if (message.role === 'user') {
    return (
      <li className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-br-md bg-primary px-4 py-2.5 break-words whitespace-pre-wrap text-primary-foreground">
          <span className="sr-only">You: </span>
          {message.content}
        </div>
      </li>
    )
  }
  return <Reply message={message} hasWeekCard={hasWeekCard} onRetry={onRetry} onDecide={onDecide} />
})

function Reply({ message, hasWeekCard, onRetry, onDecide }: MessageProps) {
  const { content, status, sources, toolCalls, approvals } = message
  const { markdown, cited } = useMemo(() => linkCitations(content, sources), [content, sources])
  const isThinking = status === 'streaming' && !markdown && !toolCalls.some((c) => c.status === 'running')

  return (
    <li className="flex min-w-0 flex-col gap-3">
      <span className="sr-only">Coach: </span>
      {toolCalls.length > 0 && (
        <div>
          {toolCalls.map((call) => (
            <ToolRow key={call.id} call={call} />
          ))}
        </div>
      )}
      {isThinking && (
        <p className="flex min-h-8 items-center gap-2 text-sm text-muted-foreground">
          <Spinner /> Thinking
        </p>
      )}
      {markdown && <Markdown text={markdown} cited={cited} />}
      {status !== 'streaming' && <SourceList cited={cited} />}
      {hasWeekCard && <WeekCard />}
      {approvals.map((approval) => (
        <ApprovalCard
          key={approval.id}
          approval={approval}
          disabled={status === 'streaming'}
          onDecide={(decision) => onDecide(approval.id, decision)}
        />
      ))}
      {status === 'error' && (
        <Alert variant="destructive">
          <CircleAlert />
          <AlertTitle>The reply is not complete</AlertTitle>
          <AlertDescription>
            <p className="text-foreground">{message.error}</p>
            {onRetry && <RetryButton onRetry={onRetry} />}
          </AlertDescription>
        </Alert>
      )}
      {status === 'stopped' && (
        <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <CircleStop className="size-4" /> You stopped this reply.
          {onRetry && <RetryButton onRetry={onRetry} />}
        </p>
      )}
      {status !== 'streaming' && markdown && (
        <div className="-ml-2 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
          <CopyButton markdown={markdown} cited={cited} />
          {message.runId && (
            <Button asChild variant="ghost" size="sm">
              <Link to={`/runs/${message.runId}`}>
                <Workflow />
                View run
              </Link>
            </Button>
          )}
          <time dateTime={message.createdAt} className="px-2">
            {formatTime(message.createdAt)}
          </time>
        </div>
      )}
    </li>
  )
}

function RetryButton({ onRetry }: { onRetry: () => void }) {
  return (
    <Button variant="outline" size="sm" className="mt-1 text-foreground" onClick={onRetry}>
      <RotateCw />
      Retry
    </Button>
  )
}

function CopyButton({ markdown, cited }: { markdown: string; cited: Source[] }) {
  const [isCopied, setIsCopied] = useState(false)

  const copy = async () => {
    const text = markdown.replace(/\[(\d+)\]\(#cite-\d+\)/g, ' [$1]')
    const list = cited.map((s, i) => `[${i + 1}] ${s.title}, ${s.section}. ${s.sourceName}: ${s.sourceUrl}`)
    await navigator.clipboard.writeText([text, ...(list.length ? [list.join('\n')] : [])].join('\n\n'))
    setIsCopied(true)
    setTimeout(() => setIsCopied(false), 2000)
  }

  return (
    <Button variant="ghost" size="sm" onClick={copy}>
      {isCopied ? <Check /> : <Copy />}
      <span aria-live="polite">{isCopied ? 'Copied' : 'Copy'}</span>
    </Button>
  )
}
