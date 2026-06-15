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
      return value >= 1000 ? value.toLocaleString() : String(value)
  }
}

export function MetricCard({ title, value, icon, format, trend, subtitle, className }: MetricCardProps) {
  const IconComponent = icon ? iconMap[icon] : null

  return (
    <Card hover className={clsx('group', className)} padding="md">
      <div className="flex items-center justify-between">
        <p className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-zinc-500">
          {title}
        </p>
        {IconComponent && (
          <IconComponent size={14} className="text-zinc-600 transition-colors group-hover:text-zinc-400" />
        )}
      </div>

      <div className="mt-4 flex items-baseline gap-1.5">
        <span className="font-mono text-[32px] font-semibold leading-none tracking-tight tabular-nums text-zinc-50">
          {formatValue(value, format)}
        </span>
        {subtitle && <span className="text-xs text-zinc-500">{subtitle}</span>}
      </div>

      {trend && (
        <div className="mt-3 flex items-center gap-1.5 border-t border-white/[0.05] pt-3">
          {trend.value > 0 ? (
            <TrendingUp size={12} className="text-zinc-300" />
          ) : trend.value < 0 ? (
            <TrendingDown size={12} className="text-zinc-500" />
          ) : (
            <Minus size={12} className="text-zinc-600" />
          )}
          <span className="font-mono text-xs tabular-nums text-zinc-400">
            {trend.value > 0 ? '+' : ''}
            {trend.value}%
          </span>
          <span className="text-xs text-zinc-600">{trend.label}</span>
        </div>
      )}
    </Card>
  )
}
