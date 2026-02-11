import clsx from 'clsx'
import { Card } from '../ui/Card'
import { ProgressBar } from '../ui/ProgressBar'
import { EmptyState } from '../ui/EmptyState'
import {
  Target,
  Activity,
  Flame,
  Dumbbell,
  Clock,
  MapPin,
  Heart,
  Zap,
  type LucideIcon,
} from 'lucide-react'

interface Goal {
  label: string
  current: number
  target: number
  unit: string
  icon?: string
}

interface GoalTrackerProps {
  title: string
  goals: Goal[]
  className?: string
}

const goalIconMap: Record<string, LucideIcon> = {
  target: Target,
  activity: Activity,
  flame: Flame,
  dumbbell: Dumbbell,
  clock: Clock,
  'map-pin': MapPin,
  heart: Heart,
  zap: Zap,
}

function getProgressColor(percent: number): string {
  if (percent >= 100) return 'bg-emerald-500'
  if (percent >= 75) return 'bg-daemon-500'
  if (percent >= 50) return 'bg-amber-500'
  return 'bg-zinc-600'
}

export function GoalTracker({ title, goals, className }: GoalTrackerProps) {
  return (
    <Card className={clsx('flex flex-col', className)}>
      <h3 className="text-sm font-medium text-zinc-300 mb-4">{title}</h3>

      {goals.length === 0 ? (
        <EmptyState
          icon={<Target size={28} />}
          title="No goals set"
          description="Set some goals to track your progress."
        />
      ) : (
        <div className="flex flex-col gap-4">
          {goals.map((goal, i) => {
            const percent = goal.target > 0
              ? Math.round((goal.current / goal.target) * 100)
              : 0
            const IconComponent = goal.icon ? goalIconMap[goal.icon] : null

            return (
              <div key={i} className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {IconComponent && (
                      <IconComponent size={14} className="text-zinc-500" />
                    )}
                    <span className="text-sm text-zinc-300">{goal.label}</span>
                  </div>
                  <span className="text-xs text-zinc-500 tabular-nums">
                    {goal.current} / {goal.target} {goal.unit}
                  </span>
                </div>
                <ProgressBar
                  value={goal.current}
                  max={goal.target}
                  color={getProgressColor(percent)}
                />
              </div>
            )
          })}
        </div>
      )}
    </Card>
  )
}
