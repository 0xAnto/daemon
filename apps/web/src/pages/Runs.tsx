import { Link } from 'react-router-dom'
import { Activity, RotateCw } from 'lucide-react'
import { ErrorState, LoadingState, Page } from '@/components/page'
import { AskButton } from '@/components/coach/ask'
import { RunStatus } from '@/components/run-status'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { api } from '@/lib/api'
import { formatCost, formatDateTime, formatLatency, formatNumber } from '@/lib/format'
import { useQuery } from '@/lib/use-query'

export default function Runs() {
  const { data: runs, error, loading, reload } = useQuery('runs', api.getRuns)

  return (
    <Page
      title="Runs"
      actions={
        <Button variant="outline" size="sm" onClick={reload} disabled={loading}>
          <RotateCw />
          Refresh
        </Button>
      }
    >
      <p className="text-muted-foreground">Each message to the coach starts a run. Open a run to see its steps.</p>
      {!runs && (error ? <ErrorState title="Could not load the runs" error={error} onRetry={reload} /> : <LoadingState rows={6} className="h-12" />)}
      {runs?.length === 0 && (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Activity />
            </EmptyMedia>
            <EmptyTitle>No runs yet</EmptyTitle>
            <EmptyDescription>Send a message to the coach. Its run shows here.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <AskButton prompt="What is my workout today?">Ask the coach</AskButton>
          </EmptyContent>
        </Empty>
      )}
      {runs && runs.length > 0 && (
        <Card className="py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">Message</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden xl:table-cell">Model</TableHead>
                <TableHead className="hidden text-right lg:table-cell">Tokens</TableHead>
                <TableHead className="hidden text-right lg:table-cell">Cost</TableHead>
                <TableHead className="hidden pr-4 text-right lg:table-cell">Latency</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {runs.map((run) => {
                const tokens = formatNumber(run.inputTokens + run.outputTokens)
                return (
                  <TableRow key={run.id} className="relative">
                    <TableCell className="w-full max-w-0 py-3 pl-4 whitespace-normal">
                      <Link to={`/runs/${run.id}`} className="line-clamp-2 font-medium after:absolute after:inset-0 lg:line-clamp-1">
                        {run.message}
                      </Link>
                      <span className="text-muted-foreground">{formatDateTime(run.createdAt)}</span>
                      <span className="block text-muted-foreground lg:hidden">
                        {[
                          `${tokens} tokens`,
                          run.costUsd !== null && formatCost(run.costUsd),
                          run.latencyMs !== null && formatLatency(run.latencyMs),
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </TableCell>
                    <TableCell>
                      <RunStatus status={run.status} />
                    </TableCell>
                    <TableCell className="hidden xl:table-cell">{run.model}</TableCell>
                    <TableCell className="hidden text-right tabular-nums lg:table-cell">{tokens}</TableCell>
                    <TableCell className="hidden text-right tabular-nums lg:table-cell">{formatCost(run.costUsd)}</TableCell>
                    <TableCell className="hidden pr-4 text-right tabular-nums lg:table-cell">{formatLatency(run.latencyMs)}</TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </Card>
      )}
    </Page>
  )
}
