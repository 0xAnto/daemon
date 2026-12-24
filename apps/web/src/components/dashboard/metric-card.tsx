import {
  Activity,
  Calendar,
  ChartColumn,
  Clock,
  Dumbbell,
  Flame,
  Heart,
  MapPin,
  Star,
  Target,
  TrendingUp,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { formatMinutes, formatNumber } from '@/lib/format'

const icons: Record<string, LucideIcon> = {
  activity: Activity,
  'bar-chart': ChartColumn,
  calendar: Calendar,
  clock: Clock,
  dumbbell: Dumbbell,
  flame: Flame,
  heart: Heart,
  'map-pin': MapPin,
  star: Star,
  target: Target,
  'trending-up': TrendingUp,
  zap: Zap,
}

interface MetricCardProps {
  title?: string
  value?: string | number
  icon?: string
  format?: 'number' | 'duration' | 'distance' | 'percentage'
  subtitle?: string
  trend?: { value: number; label: string }
}

function formatValue(value: string | number, format: MetricCardProps['format']): string {
  if (typeof value === 'string') return value
  if (format === 'duration') return formatMinutes(value)
  if (format === 'distance') return `${formatNumber(value)} km`
  if (format === 'percentage') return `${Math.round(value)}%`
  return formatNumber(value)
}

export function MetricCard({ title, value, icon, format, subtitle, trend }: MetricCardProps) {
  if (value === undefined) return null
  const Icon = icons[icon ?? '']

  return (
    <Card size="sm">
      <CardContent className="gap-1">
        <div className="flex items-center justify-between gap-2 text-muted-foreground">
          <h2>{title}</h2>
          {Icon && <Icon className="size-4" />}
        </div>
        <p className="text-2xl font-semibold">{formatValue(value, format)}</p>
        {trend && (
          <p className="text-muted-foreground">
            {trend.value > 0 && '+'}
            {trend.value}% {trend.label}
          </p>
        )}
        {subtitle && <p className="text-muted-foreground">{subtitle}</p>}
      </CardContent>
    </Card>
  )
}
