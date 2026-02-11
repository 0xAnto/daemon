import { useState } from 'react'
import clsx from 'clsx'
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
  type TooltipProps,
} from 'recharts'
import { Card } from '../ui/Card'
import { EmptyState } from '../ui/EmptyState'
import { TrendingUp } from 'lucide-react'

interface MetricData {
  label: string
  data: Array<{ date: string; value: number }>
  color?: string
  unit?: string
}

interface ProgressChartProps {
  title?: string
  metrics: MetricData[]
  period?: '7d' | '30d' | '90d'
  className?: string
}

const defaultColors = ['#5c7cfa', '#22c55e', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4']

const periodLabels = {
  '7d': 'Last 7 days',
  '30d': 'Last 30 days',
  '90d': 'Last 90 days',
}

function CustomTooltip({
  active,
  payload,
  label,
}: TooltipProps<number, string>) {
  if (!active || !payload?.length) return null

  return (
    <div className="bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 shadow-xl">
      <p className="text-xs text-zinc-400 mb-1.5">{String(label)}</p>
      {payload.map((item, i) => (
        <div key={i} className="flex items-center gap-2">
          <div
            className="w-2 h-2 rounded-full"
            style={{ backgroundColor: item.color }}
          />
          <span className="text-xs text-zinc-300">{item.name}:</span>
          <span className="text-xs font-medium text-zinc-100">{item.value}</span>
        </div>
      ))}
    </div>
  )
}

export function ProgressChart({
  title = 'Progress',
  metrics,
  period: initialPeriod = '30d',
  className,
}: ProgressChartProps) {
  const [period, setPeriod] = useState(initialPeriod)

  // Merge all metrics into a single dataset keyed by date
  const mergedData: Record<string, Record<string, unknown>> = {}

  for (const metric of metrics) {
    for (const point of metric.data) {
      if (!mergedData[point.date]) {
        mergedData[point.date] = { date: point.date }
      }
      mergedData[point.date][metric.label] = point.value
    }
  }

  // Sort by date and filter by period
  const now = new Date()
  const periodDays = period === '7d' ? 7 : period === '30d' ? 30 : 90
  const cutoff = new Date(now.getTime() - periodDays * 86400000)

  const chartData = Object.values(mergedData)
    .filter((d) => {
      try {
        return new Date(d.date as string) >= cutoff
      } catch {
        return true
      }
    })
    .sort((a, b) => {
      try {
        return new Date(a.date as string).getTime() - new Date(b.date as string).getTime()
      } catch {
        return 0
      }
    })

  const hasData = metrics.length > 0 && chartData.length > 0

  return (
    <Card className={clsx('flex flex-col', className)}>
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-medium text-zinc-300">{title}</h3>

        <div className="flex gap-1">
          {(['7d', '30d', '90d'] as const).map((p) => (
            <button
              key={p}
              onClick={() => setPeriod(p)}
              className={clsx(
                'px-2.5 py-1 text-xs font-medium rounded-md transition-colors duration-150',
                period === p
                  ? 'bg-daemon-600/20 text-daemon-400'
                  : 'text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800',
              )}
            >
              {periodLabels[p]}
            </button>
          ))}
        </div>
      </div>

      {!hasData ? (
        <EmptyState
          icon={<TrendingUp size={32} />}
          title="No progress data"
          description="Track some activities to see your progress over time."
        />
      ) : (
        <div style={{ width: '100%', height: 300 }}>
          <ResponsiveContainer>
            <LineChart
              data={chartData}
              margin={{ top: 5, right: 5, bottom: 5, left: -10 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="#3f3f46"
                vertical={false}
              />
              <XAxis
                dataKey="date"
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#71717a', fontSize: 11 }}
                dy={8}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#71717a', fontSize: 11 }}
                dx={-4}
              />
              <Tooltip content={<CustomTooltip />} cursor={{ stroke: '#52525b' }} />
              <Legend
                wrapperStyle={{ fontSize: 12, color: '#a1a1aa' }}
                iconType="circle"
                iconSize={8}
              />

              {metrics.map((metric, i) => (
                <Line
                  key={metric.label}
                  type="monotone"
                  dataKey={metric.label}
                  name={metric.label}
                  stroke={metric.color || defaultColors[i % defaultColors.length]}
                  strokeWidth={2}
                  dot={false}
                  activeDot={{
                    fill: metric.color || defaultColors[i % defaultColors.length],
                    r: 4,
                    strokeWidth: 2,
                    stroke: '#18181b',
                  }}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  )
}
