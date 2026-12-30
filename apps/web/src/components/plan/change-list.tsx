import { ArrowRight } from 'lucide-react'
import { cn } from 'cn'
import { SourceLink } from '@/components/plan/coach-notes'
import { TypeIcon } from '@/components/session-parts'
import { Checkbox } from '@/components/ui/checkbox'
import { capitalize, formatDay, formatMinutes, formatNumber } from '@/lib/format'
import { sessionTitle } from '@/lib/plan'
import type { SessionChange, SessionValues } from '@/types'

const Arrow = () => <ArrowRight className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-label="changes to" />

const fields: { label: string; read: (values: SessionValues) => string | undefined }[] = [
  { label: 'Session', read: (v) => v.description || capitalize(v.type) },
  { label: 'Distance', read: (v) => (v.distanceKm ? `${formatNumber(v.distanceKm, 2)} km` : undefined) },
  { label: 'Time', read: (v) => (v.durationMin ? formatMinutes(v.durationMin) : undefined) },
  { label: 'Effort', read: (v) => (v.intensity ? capitalize(v.intensity) : undefined) },
]

interface ChangeListProps {
  changes: SessionChange[]
  /** With `onToggle`, each change has a checkbox. */
  selected?: string[]
  onToggle?: (sessionId: string) => void
}

/** Each session that changes, with only the values that are different. */
export function ChangeList({ changes, selected, onToggle }: ChangeListProps) {
  return (
    <ul className="divide-y rounded-lg border">
      {changes.map((change) => {
        const { sessionId, date, before, after, reason, source } = change
        const isOff = onToggle && !selected?.includes(sessionId)
        const heading = (
          <>
            <TypeIcon type={before.type} className={cn('size-8', isOff && 'opacity-60')} />
            <span className="grid min-w-0">
              <span className="font-medium">{sessionTitle(before)}</span>
              <span className="text-muted-foreground">{formatDay(date, { weekday: 'long' })}</span>
            </span>
          </>
        )
        return (
          <li key={sessionId} className="grid gap-2.5 p-3 text-sm">
            {onToggle ? (
              <label className="flex cursor-pointer items-center gap-3 pointer-coarse:min-h-11">
                <Checkbox checked={!isOff} onCheckedChange={() => onToggle(sessionId)} />
                {heading}
              </label>
            ) : (
              <div className="flex items-center gap-3">{heading}</div>
            )}
            <div className={cn('grid gap-2', onToggle && 'sm:pl-8', isOff && 'opacity-60')}>
              <dl className="grid gap-1 tabular-nums">
                {(after.type === 'rest' ? fields.slice(0, 1) : fields).map(({ label, read }) => {
                  const [old, next] = [read(before), read(after)]
                  if (old === next) return null
                  return (
                    <div key={label} className="flex gap-2">
                      <dt className="w-16 shrink-0 text-muted-foreground">{label}</dt>
                      <dd className="flex min-w-0 flex-wrap items-start gap-x-2">
                        <span className="text-muted-foreground">{old ?? 'None'}</span>
                        <span className="flex items-start gap-2 font-medium">
                          <Arrow />
                          {next ?? 'None'}
                        </span>
                      </dd>
                    </div>
                  )
                })}
              </dl>
              {reason && <p className="max-w-prose text-pretty">{reason}</p>}
              <SourceLink source={source} />
            </div>
          </li>
        )
      })}
    </ul>
  )
}

/** The planned distance of a week, before and after the changes. */
export function WeekDistance({ label, before, after }: { label: string; before: number; after: number }) {
  const km = (value: number) => `${formatNumber(value)} km`
  const percent = before > 0 ? Math.round(((after - before) / before) * 100) : 0
  if (before === 0 && after === 0) return null
  return (
    <p className="flex flex-wrap items-start gap-x-2 text-sm tabular-nums">
      <span className="text-muted-foreground">{label}</span>
      {km(before) === km(after) ? (
        <span className="font-medium">{km(after)}, no change</span>
      ) : (
        <span className="flex items-start gap-2">
          <span className="text-muted-foreground">{km(before)}</span>
          <Arrow />
          <span className="font-medium">{km(after)}</span>
          {percent !== 0 && (
            <span className="text-muted-foreground">
              ({percent > 0 ? '+' : '−'}
              {Math.abs(percent)}%)
            </span>
          )}
        </span>
      )}
    </p>
  )
}
