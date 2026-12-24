import type { ReactNode } from 'react'
import { AlertCircle, RotateCw } from 'lucide-react'
import { CoachButton } from '@/components/coach/coach-panel'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { SidebarTrigger } from '@/components/ui/sidebar'
import { useTitle } from '@/lib/use-title'

export function PageHeader({ title, detail, actions }: { title: string; detail?: string; actions?: ReactNode }) {
  useTitle(title)
  return (
    <header className="flex min-h-14 shrink-0 items-center gap-2 border-b px-3 py-1 sm:px-4">
      <SidebarTrigger />
      <div className="flex min-w-0 flex-1 items-baseline gap-2.5">
        <h1 className="truncate text-base font-semibold">{title}</h1>
        {detail && <span className="truncate text-sm text-muted-foreground">{detail}</span>}
      </div>
      {actions}
      <CoachButton />
    </header>
  )
}

export function Page({ children, ...header }: { title: string; detail?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <>
      <PageHeader {...header} />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-4 max-md:pb-24 sm:p-6">{children}</div>
      </div>
    </>
  )
}

export function ErrorState({ title, error, onRetry }: { title: string; error?: Error; onRetry: () => void }) {
  return (
    <Alert variant="destructive">
      <AlertCircle />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>
        {error && <p className="mb-2 text-foreground">{error.message}</p>}
        <Button variant="outline" size="sm" className="w-fit text-foreground" onClick={onRetry}>
          <RotateCw />
          Retry
        </Button>
      </AlertDescription>
    </Alert>
  )
}

export function LoadingState({ rows = 3, className = 'h-24' }: { rows?: number; className?: string }) {
  return (
    <div role="status" className="flex flex-col gap-3">
      <span className="sr-only">Loading</span>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className={className} />
      ))}
    </div>
  )
}
