import clsx from 'clsx'
import { Card } from '../ui/Card'
import {
  Activity,
  Clock,
  Flame,
  MapPin,
  TrendingUp,
  TrendingDown,
  Minus,
  Zap,
  Heart,
  Target,
  Star,
  Calendar,
  BarChart3,
  Dumbbell,
  type LucideIcon,
} from 'lucide-react'

interface MetricCardProps {
  title: string
  value: string | number
  icon?: string
  format?: 'number' | 'duration' | 'distance' | 'percentage'
  trend?: { value: number; label: string }
  color?: string
  subtitle?: string
  className?: string
}

const iconMap: Record<string, LucideIcon> = {
  activity: Activity,
  clock: Clock,
  flame: Flame,
  'map-pin': MapPin,
  'trending-up': TrendingUp,
  zap: Zap,
  heart: Heart,
  target: Target,
  star: Star,
  calendar: Calendar,
  'bar-chart': BarChart3,
  dumbbell: Dumbbell,
}

const iconColorMap: Record<string, string> = {
  activity: 'bg-emerald-500/10 text-emerald-400',
  clock: 'bg-blue-500/10 text-blue-400',
  flame: 'bg-orange-500/10 text-orange-400',
  'map-pin': 'bg-violet-500/10 text-violet-400',
  'trending-up': 'bg-daemon-500/10 text-daemon-400',
  zap: 'bg-amber-500/10 text-amber-400',
  heart: 'bg-rose-500/10 text-rose-400',
  target: 'bg-cyan-500/10 text-cyan-400',
  star: 'bg-yellow-500/10 text-yellow-400',
  calendar: 'bg-indigo-500/10 text-indigo-400',
  'bar-chart': 'bg-teal-500/10 text-teal-400',
  dumbbell: 'bg-purple-500/10 text-purple-400',
}

function formatValue(value: string | number, format?: string): string {
  if (typeof value === 'string') return value

  switch (format) {
    case 'duration': {
      const hours = Math.floor(value / 60)
      const mins = value % 60
      return hours > 0 ? `${hours}h ${mins}m` : `${mins}m`
    }
    case 'distance':
      return value % 1 === 0 ? `${value}` : value.toFixed(1)
    case 'percentage':
      return `${Math.round(value)}%`
    case 'number':
    default:
      return typeof value === 'number' && value >= 1000
        ? value.toLocaleString()
        : String(value)
  }
}

export function MetricCard({
  title,
  value,
  icon,
  format,
  trend,
  color,
  subtitle,
  className,
}: MetricCardProps) {
  const IconComponent = icon ? iconMap[icon] : null
  const iconColors = icon ? (iconColorMap[icon] || 'bg-daemon-500/10 text-daemon-400') : ''

  return (
    <Card hover glow className={clsx('relative overflow-hidden', className)}>
      <div className="flex items-start justify-between">
        <div className="flex flex-col gap-1">
          <p className="text-xs font-medium text-zinc-500 uppercase tracking-wider">
            {title}
          </p>
          <div className="flex items-baseline gap-2">
            <p
              className="text-2xl font-bold text-zinc-100 tabular-nums tracking-tight"
              style={color ? { color } : undefined}
            >
              {formatValue(value, format)}
            </p>
            {subtitle && (
              <span className="text-sm text-zinc-500">{subtitle}</span>
            )}
          </div>
        </div>
        {IconComponent && (
          <div className={clsx('rounded-lg p-2.5', iconColors)}>
            <IconComponent size={20} />
          </div>
        )}
      </div>

      {trend && (
        <div className="mt-3 flex items-center gap-1.5">
          {trend.value > 0 ? (
            <TrendingUp size={14} className="text-emerald-400" />
          ) : trend.value < 0 ? (
            <TrendingDown size={14} className="text-red-400" />
          ) : (
            <Minus size={14} className="text-zinc-500" />
          )}
          <span
            className={clsx(
              'text-xs font-medium tabular-nums',
              trend.value > 0
                ? 'text-emerald-400'
                : trend.value < 0
                  ? 'text-red-400'
                  : 'text-zinc-500',
            )}
          >
            {trend.value > 0 ? '+' : ''}
            {trend.value}%
          </span>
          <span className="text-xs text-zinc-500">{trend.label}</span>
        </div>
      )}
    </Card>
  )
}
