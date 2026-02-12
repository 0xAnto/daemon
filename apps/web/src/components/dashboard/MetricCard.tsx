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

const iconColorMap: Record<string, { bg: string; text: string; accent: string }> = {
  activity: { bg: 'bg-emerald-500/10', text: 'text-emerald-400', accent: 'from-emerald-500/60 to-emerald-500/0' },
  clock: { bg: 'bg-blue-500/10', text: 'text-blue-400', accent: 'from-blue-500/60 to-blue-500/0' },
  flame: { bg: 'bg-orange-500/10', text: 'text-orange-400', accent: 'from-orange-500/60 to-orange-500/0' },
  'map-pin': { bg: 'bg-violet-500/10', text: 'text-violet-400', accent: 'from-violet-500/60 to-violet-500/0' },
  'trending-up': { bg: 'bg-daemon-500/10', text: 'text-daemon-400', accent: 'from-daemon-500/60 to-daemon-500/0' },
  zap: { bg: 'bg-amber-500/10', text: 'text-amber-400', accent: 'from-amber-500/60 to-amber-500/0' },
  heart: { bg: 'bg-rose-500/10', text: 'text-rose-400', accent: 'from-rose-500/60 to-rose-500/0' },
  target: { bg: 'bg-cyan-500/10', text: 'text-cyan-400', accent: 'from-cyan-500/60 to-cyan-500/0' },
  star: { bg: 'bg-yellow-500/10', text: 'text-yellow-400', accent: 'from-yellow-500/60 to-yellow-500/0' },
  calendar: { bg: 'bg-indigo-500/10', text: 'text-indigo-400', accent: 'from-indigo-500/60 to-indigo-500/0' },
  'bar-chart': { bg: 'bg-teal-500/10', text: 'text-teal-400', accent: 'from-teal-500/60 to-teal-500/0' },
  dumbbell: { bg: 'bg-purple-500/10', text: 'text-purple-400', accent: 'from-purple-500/60 to-purple-500/0' },
}

const defaultIconColors = { bg: 'bg-daemon-500/10', text: 'text-daemon-400', accent: 'from-daemon-500/60 to-daemon-500/0' }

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
  const iconColors = icon ? (iconColorMap[icon] || defaultIconColors) : defaultIconColors

  return (
    <Card hover glow className={clsx('relative overflow-hidden', className)} padding="none">
      {/* Accent gradient line at top */}
      <div className={clsx('h-0.5 bg-gradient-to-r', iconColors.accent)} />

      <div className="p-5">
        <div className="flex items-start justify-between">
          <div className="flex flex-col gap-1.5">
            <p className="text-[11px] font-medium text-zinc-500 uppercase tracking-widest">
              {title}
            </p>
            <div className="flex items-baseline gap-2">
              <p
                className="text-2xl font-bold text-zinc-50 tabular-nums tracking-tight"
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
            <div className={clsx('rounded-lg p-2.5', iconColors.bg)}>
              <IconComponent size={20} className={iconColors.text} />
            </div>
          )}
        </div>

        {trend && (
          <div className="mt-3 pt-3 border-t border-zinc-800/50 flex items-center gap-1.5">
            {trend.value > 0 ? (
              <TrendingUp size={13} className="text-emerald-400" />
            ) : trend.value < 0 ? (
              <TrendingDown size={13} className="text-red-400" />
            ) : (
              <Minus size={13} className="text-zinc-500" />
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
            <span className="text-xs text-zinc-600">{trend.label}</span>
          </div>
        )}
      </div>
    </Card>
  )
}
