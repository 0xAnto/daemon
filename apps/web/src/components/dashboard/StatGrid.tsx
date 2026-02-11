import clsx from 'clsx'
import { Card } from '../ui/Card'
import {
  Activity,
  Clock,
  Flame,
  MapPin,
  Zap,
  Heart,
  Target,
  Star,
  Calendar,
  BarChart3,
  Dumbbell,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react'

interface Stat {
  label: string
  value: string | number
  icon?: string
  color?: string
}

interface StatGridProps {
  title?: string
  stats: Stat[]
  columns?: number
  className?: string
}

const statIconMap: Record<string, LucideIcon> = {
  activity: Activity,
  clock: Clock,
  flame: Flame,
  'map-pin': MapPin,
  zap: Zap,
  heart: Heart,
  target: Target,
  star: Star,
  calendar: Calendar,
  'bar-chart': BarChart3,
  dumbbell: Dumbbell,
  'trending-up': TrendingUp,
}

export function StatGrid({
  title,
  stats,
  columns = 3,
  className,
}: StatGridProps) {
  return (
    <Card className={clsx('flex flex-col', className)}>
      {title && (
        <h3 className="text-sm font-medium text-zinc-300 mb-4">{title}</h3>
      )}

      <div
        className="grid gap-4"
        style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
      >
        {stats.map((stat, i) => {
          const IconComponent = stat.icon ? statIconMap[stat.icon] : null

          return (
            <div
              key={i}
              className="flex flex-col items-center gap-1.5 p-3 rounded-lg bg-zinc-800/40"
            >
              {IconComponent && (
                <IconComponent
                  size={16}
                  className="text-zinc-500"
                  style={stat.color ? { color: stat.color } : undefined}
                />
              )}
              <span
                className="text-lg font-bold text-zinc-100 tabular-nums"
                style={stat.color ? { color: stat.color } : undefined}
              >
                {stat.value}
              </span>
              <span className="text-xs text-zinc-500 text-center">
                {stat.label}
              </span>
            </div>
          )
        })}
      </div>
    </Card>
  )
}
