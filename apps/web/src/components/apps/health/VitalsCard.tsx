import clsx from 'clsx'
import {
  Heart,
  Activity,
  Moon,
  Footprints,
  Thermometer,
  Droplets,
  Wind,
  Gauge,
  TrendingUp,
  TrendingDown,
  Minus,
  type LucideIcon,
} from 'lucide-react'

interface Vital {
  name: string
  value: string | number
  unit: string
  icon?: string
  status?: 'normal' | 'elevated' | 'low'
  trend?: 'up' | 'down' | 'stable'
}

interface VitalsCardProps {
  title?: string
  vitals: Vital[]
  className?: string
}

const iconMap: Record<string, LucideIcon> = {
  heart: Heart,
  activity: Activity,
  moon: Moon,
  footprints: Footprints,
  thermometer: Thermometer,
  droplets: Droplets,
  wind: Wind,
  gauge: Gauge,
}

const statusConfig: Record<string, { color: string; bg: string; border: string; label: string }> = {
  normal: {
    color: 'text-emerald-400',
    bg: 'bg-emerald-500/10',
    border: 'border-emerald-500/20',
    label: 'Normal',
  },
  elevated: {
    color: 'text-amber-400',
    bg: 'bg-amber-500/10',
    border: 'border-amber-500/20',
    label: 'Elevated',
  },
  low: {
    color: 'text-red-400',
    bg: 'bg-red-500/10',
    border: 'border-red-500/20',
    label: 'Low',
  },
}

const TrendIcon = ({ trend }: { trend: 'up' | 'down' | 'stable' }) => {
  switch (trend) {
    case 'up':
      return <TrendingUp size={12} className="text-emerald-400" />
    case 'down':
      return <TrendingDown size={12} className="text-red-400" />
    case 'stable':
      return <Minus size={12} className="text-zinc-500" />
  }
}

export function VitalsCard({
  title = 'Vitals',
  vitals,
  className,
}: VitalsCardProps) {
  const isEmpty = !vitals || vitals.length === 0

  return (
    <div
      className={clsx(
        'bg-zinc-900 border border-zinc-800 rounded-xl p-5',
        className,
      )}
    >
      <h3 className="text-sm font-medium text-zinc-300 mb-4">{title}</h3>

      {isEmpty ? (
        <div className="flex flex-col items-center justify-center py-10 text-center">
          <Heart size={28} className="text-zinc-600 mb-3" />
          <p className="text-sm text-zinc-400">No vitals data</p>
          <p className="text-xs text-zinc-500 mt-1">
            Connect a health device to start tracking.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          {vitals.map((vital, i) => {
            const Icon = vital.icon ? (iconMap[vital.icon] ?? Activity) : Activity
            const status = vital.status ? statusConfig[vital.status] : statusConfig.normal

            return (
              <div
                key={i}
                className={clsx(
                  'rounded-lg border p-3 transition-colors',
                  status.border,
                  'bg-zinc-800/30',
                )}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className={clsx('rounded-md p-1.5', status.bg)}>
                    <Icon size={14} className={status.color} />
                  </div>
                  {vital.trend && <TrendIcon trend={vital.trend} />}
                </div>

                <div className="flex items-baseline gap-1">
                  <span className="text-xl font-bold text-zinc-100 tabular-nums">
                    {vital.value}
                  </span>
                  <span className="text-xs text-zinc-500">{vital.unit}</span>
                </div>

                <div className="flex items-center justify-between mt-1">
                  <span className="text-[10px] text-zinc-400">{vital.name}</span>
                  <span className={clsx('text-[10px] font-medium', status.color)}>
                    {status.label}
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
