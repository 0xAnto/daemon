import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Bot, ChevronDown, CircleAlert, Layers, Wrench } from 'lucide-react'
import { JsonBlock } from '@/components/json-block'
import { ErrorState, LoadingState, Page } from '@/components/page'
import { RunStatus } from '@/components/run-status'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { api } from '@/lib/api'
import { formatCost, formatDateTime, formatLatency, formatNumber } from '@/lib/format'
import { resultStatus, toolLabel } from '@/lib/tools'
import { useQuery } from '@/lib/use-query'
import type { AgentRun, RunStep } from '@/types'

const kinds = {
  context: { label: 'Context', Icon: Layers },
  llm: { label: 'Model call', Icon: Bot },
  tool: { label: 'Tool', Icon: Wrench },
}

export default function RunDetail() {
  const { runId = '' } = useParams()
  const { data: run, error, reload } = useQuery(`run:${runId}`, () => api.getRun(runId))

  return (
    <Page
      title="Run"
      actions={
        <Button asChild variant="outline" size="sm">
          <Link to="/runs">
            <ArrowLeft />
            All runs
          </Link>
        </Button>
      }
    >
      {!run && (error ? <ErrorState title="Could not load the run" error={error} onRetry={reload} /> : <LoadingState />)}
      {run && <Run run={run} />}
    </Page>
  )
}

function Run({ run }: { run: AgentRun }) {
  const facts = [
    ['Model', run.model],
    ['Latency', formatLatency(run.latencyMs)],
    ['Input tokens', formatNumber(run.inputTokens)],
    ['Output tokens', formatNumber(run.outputTokens)],
    ['Cost', formatCost(run.costUsd)],
  ]
  const total = Math.max(
    run.steps.reduce((sum, step) => sum + step.latencyMs, 0),
    1,
  )
  let elapsed = 0

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="break-words">
            <h2>{run.message}</h2>
          </CardTitle>
          <CardDescription className="flex flex-wrap items-center gap-2">
            <RunStatus status={run.status} />
            {formatDateTime(run.createdAt)}
            <Link to={`/chat/${run.sessionId}`} className="font-medium text-foreground underline underline-offset-4">
              Open chat
            </Link>
          </CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-5">
            {facts.map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="font-medium break-words">{value}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>
      {run.error && (
        <Alert variant="destructive">
          <CircleAlert />
          <AlertTitle>The run failed</AlertTitle>
          <AlertDescription className="text-foreground">{run.error}</AlertDescription>
        </Alert>
      )}
      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Steps</h2>
          </CardTitle>
          <CardDescription>Each bar shows when a step starts and how long it takes.</CardDescription>
        </CardHeader>
        <CardContent>
          {run.steps.length === 0 && <p className="text-muted-foreground">This run has no recorded steps.</p>}
          <ol className="divide-y">
            {run.steps.map((step, i) => {
              const start = (elapsed / total) * 100
              elapsed += step.latencyMs
              return <Step key={i} step={step} start={start} width={(step.latencyMs / total) * 100} />
            })}
          </ol>
        </CardContent>
      </Card>
    </>
  )
}

function Step({ step, start, width }: { step: RunStep; start: number; width: number }) {
  const { label, Icon } = kinds[step.kind]
  const name = {
    context: 'Read memory and training data',
    llm: step.name,
    tool: toolLabel(step.name, step.error ? 'failed' : resultStatus(step.output)),
  }[step.kind]
  const hasDetails = step.input !== undefined || step.output !== undefined || step.error !== undefined

  return (
    <li>
      <Collapsible>
        <CollapsibleTrigger
          disabled={!hasDetails}
          className="group grid w-full grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-2 rounded-md py-3 text-left"
        >
          <span className="flex size-9 items-center justify-center rounded-lg bg-secondary text-secondary-foreground">
            <Icon className="size-4" />
          </span>
          <span className="grid min-w-0">
            <span className="truncate font-medium">{name}</span>
            <span className="text-muted-foreground">
              {label}
              {step.inputTokens !== undefined && ` · ${formatNumber(step.inputTokens)} in`}
              {step.outputTokens !== undefined && ` · ${formatNumber(step.outputTokens)} out`}
            </span>
          </span>
          <span className="flex items-center gap-2 tabular-nums">
            {step.error && (
              <>
                <CircleAlert className="size-4 text-destructive" />
                <span className="sr-only">Failed</span>
              </>
            )}
            {formatLatency(step.latencyMs)}
            <ChevronDown
              className={`size-4 transition-transform group-data-[state=open]:rotate-180 ${hasDetails ? '' : 'invisible'}`}
            />
          </span>
          <span className="col-span-3 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
            <span
              className="block h-full min-w-1 rounded-full bg-chart-3 dark:bg-chart-2"
              style={{ marginLeft: `min(${start}%, calc(100% - 4px))`, width: `${width}%` }}
            />
          </span>
        </CollapsibleTrigger>
        <CollapsibleContent className="grid gap-3 pb-4">
          {step.error && <p className="text-destructive">{step.error}</p>}
          {step.input !== undefined && <JsonBlock label="Input" value={step.input} />}
          {step.output !== undefined && <JsonBlock label="Output" value={step.output} />}
        </CollapsibleContent>
      </Collapsible>
    </li>
  )
}
