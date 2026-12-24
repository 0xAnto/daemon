import {
  Activity,
  Bike,
  CircleCheck,
  CircleDashed,
  CircleX,
  Dumbbell,
  Flame,
  Footprints,
  Moon,
  PersonStanding,
  Sun,
  Waves,
  type LucideIcon,
} from 'lucide-react'
import { cn } from 'cn'
import { capitalize, formatNumber } from '@/lib/format'
import type { PlanSession, SessionStatus } from '@/types'

/** Old workouts have free text as their type. */
const types: [RegExp, LucideIcon, string][] = [
  [/walk|hike/i, PersonStanding, 'var(--type-walk)'],
  [/run/i, Footprints, 'var(--type-run)'],
  [/cycl|bike/i, Bike, 'var(--type-cycling)'],
  [/swim/i, Waves, 'var(--type-swim)'],
  [/strength|weight|lift|gym/i, Dumbbell, 'var(--type-strength)'],
  [/hiit/i, Flame, 'var(--type-hiit)'],
  [/yoga|mobility/i, Activity, 'var(--type-yoga)'],
  [/rest/i, Moon, 'var(--muted-foreground)'],
]

export function TypeIcon({ type, className }: { type: string; className?: string }) {
  const [, Icon, color] = types.find(([pattern]) => pattern.test(type)) ?? [null, Activity, 'var(--muted-foreground)']
  return (
    <span
      className={cn(
        'flex size-9 shrink-0 items-center justify-center rounded-lg bg-(--type)/12 text-(--type) *:size-1/2 dark:bg-(--type)/18',
        className,
      )}
      style={{ '--type': color } as React.CSSProperties}
    >
      <Icon aria-hidden />
    </span>
  )
}

const levels = ['easy', 'moderate', 'hard']

export function Effort({ intensity, className }: { intensity?: string; className?: string }) {
  if (!intensity || intensity === 'rest') return null
  const level = levels.indexOf(intensity) + 1
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap', className)}>
      {level > 0 && (
        <span className="flex items-end gap-px" aria-hidden>
          {levels.map((name, i) => (
            <span
              key={name}
              className={cn('w-[3px] rounded-[1px]', i < level ? 'bg-foreground' : 'bg-foreground/20')}
              style={{ height: 4 + i * 3 }}
            />
          ))}
        </span>
      )}
      <span className="sr-only">Effort: </span>
      {capitalize(intensity)}
    </span>
  )
}

const statuses: Record<SessionStatus, { label: string; Icon: LucideIcon; className?: string }> = {
  done: { label: 'Done', Icon: CircleCheck, className: 'text-done' },
  today: { label: 'Today', Icon: Sun },
  missed: { label: 'Missed', Icon: CircleX, className: 'text-destructive' },
  upcoming: { label: 'Planned', Icon: CircleDashed },
  rest: { label: 'Rest', Icon: Moon },
}

export function Status({ status, className }: { status: SessionStatus; className?: string }) {
  const { label, Icon, className: iconClass } = statuses[status]
  return (
    <span className={cn('inline-flex items-center gap-1 whitespace-nowrap', className)}>
      <Icon className={cn('size-3.5 shrink-0', iconClass)} aria-hidden />
      <span data-label>{label}</span>
    </span>
  )
}

/** "6.4 of 6.5 km". */
export function DoneOf({ done, planned, unit }: { done: number; planned: number; unit: string }) {
  return (
    <>
      <span className="font-medium text-foreground">{formatNumber(done)}</span>
      {planned > 0 && ` of ${formatNumber(planned)}`} {unit}
    </>
  )
}

export const actualResult = ({ workout }: PlanSession) =>
  workout && {
    ...workout,
    pace: workout.pacePerKm && `${workout.pacePerKm.replace(/\s*\/\s*km$/, '')} /km`,
  }
