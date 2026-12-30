import { useMemo } from 'react'
import { RotateCcw } from 'lucide-react'
import { ImportButton } from '@/components/import/import-provider'
import { ErrorState, LoadingState, Page } from '@/components/page'
import { DynamicRenderer } from '@/components/registry/dynamic-renderer'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api'
import { buildDashboardData } from '@/lib/dashboard-data'
import { resetLayout, useDashboardLayout } from '@/lib/dashboard-layout'
import { useQuery } from '@/lib/use-query'

export default function Progress() {
  const { schema, isChanged } = useDashboardLayout()
  const workouts = useQuery('workouts', api.getWorkouts)
  const plan = useQuery('plan', api.getPlan)
  const strength = useQuery('strength', api.getStrength)
  const queries = [workouts, plan, strength]
  const failed = queries.filter((q) => q.error && q.data === undefined)
  const isLoading = queries.some((q) => q.data === undefined && !q.error)

  const data = useMemo(
    () => buildDashboardData(workouts.data, plan.data, strength.data),
    [workouts.data, plan.data, strength.data],
  )

  return (
    <Page
      title="Progress"
      actions={
        <>
          {isChanged && (
            <Button variant="outline" size="sm" onClick={resetLayout}>
              <RotateCcw />
              Reset layout
            </Button>
          )}
          <ImportButton />
        </>
      }
    >
      {failed.length > 0 && (
        <ErrorState
          title={failed.length === queries.length ? 'Could not load your progress' : 'Some data did not load'}
          error={failed[0].error}
          onRetry={() => failed.forEach((q) => q.reload())}
        />
      )}
      {isLoading ? (
        <LoadingState rows={4} className="h-40" />
      ) : (
        failed.length < queries.length && <DynamicRenderer node={schema.layout} data={data} />
      )}
      {!isLoading && !isChanged && failed.length === 0 && (
        <p className="text-sm text-muted-foreground">
          You can ask the coach to change this page, for example "Show strength first".
        </p>
      )}
    </Page>
  )
}
