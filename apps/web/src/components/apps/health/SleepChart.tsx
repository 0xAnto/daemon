import clsx from 'clsx'
import { Moon } from 'lucide-react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  type TooltipProps,
} from 'recharts'

interface SleepEntry {
  date: string
  hours: number
  quality: number
  bedtime?: string
  waketime?: string
  deep_sleep?: number
  rem_sleep?: number
  light_sleep?: number
}

interface SleepChartProps {
  title?: string
  data: SleepEntry[]
  period?: '7d' | '30d'
  className?: string
}

function formatDateShort(dateStr: string): string {
  const date = new Date(dateStr)
  return date.toLocaleDateString('en-US', { weekday: 'short' })
}

function CustomTooltip({
  active,
  payload,
}: TooltipProps<number, string>) {
  if (!active || !payload?.length) return null

  const entry = payload[0].payload as SleepEntry & { displayDate: string }

  return (
    <div className="bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2.5 shadow-xl">
      <p className="text-xs text-zinc-400 mb-1.5">{entry.displayDate}</p>
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-4">
          <span className="text-xs text-zinc-400">Total</span>
          <span className="text-xs font-medium text-zinc-200">
            {entry.hours.toFixed(1)}h
          </span>
        </div>
        {entry.deep_sleep != null && (
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-1.5">
              <div className="w-2 h-2 rounded-full bg-indigo-500" />
              <span className="text-[10px] text-zinc-400">Deep</span>
            </div>
            <span className="text-[10px] font-medium text-zinc-300">
              {entry.deep_sleep.toFixed(1)}h
            </span>
          </div>
        )}
        {entry.rem_sleep != null && (
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-1.5">
              <div className="w-2 h-2 rounded-full bg-violet-500" />
              <span className="text-[10px] text-zinc-400">REM</span>
            </div>
            <span className="text-[10px] font-medium text-zinc-300">
              {entry.rem_sleep.toFixed(1)}h
            </span>
          </div>
        )}
        {entry.light_sleep != null && (
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-1.5">
              <div className="w-2 h-2 rounded-full bg-blue-400" />
              <span className="text-[10px] text-zinc-400">Light</span>
            </div>
            <span className="text-[10px] font-medium text-zinc-300">
              {entry.light_sleep.toFixed(1)}h
            </span>
          </div>
        )}
        {entry.bedtime && entry.waketime && (
          <div className="flex items-center gap-2 mt-1 pt-1 border-t border-zinc-700">
            <span className="text-[10px] text-zinc-500">
              {entry.bedtime} - {entry.waketime}
            </span>
          </div>
        )}
        <div className="flex items-center justify-between gap-4 mt-0.5">
          <span className="text-[10px] text-zinc-400">Quality</span>
          <span className="text-[10px] font-medium text-emerald-400">
            {entry.quality}/10
          </span>
        </div>
      </div>
    </div>
  )
}

export function SleepChart({
  title = 'Sleep',
  data,
  className,
}: SleepChartProps) {
  const isEmpty = !data || data.length === 0

  const chartData = data.map((entry) => {
    const deep = entry.deep_sleep ?? 0
    const rem = entry.rem_sleep ?? 0
    const light = entry.light_sleep ?? 0
    const hasStages = entry.deep_sleep != null || entry.rem_sleep != null || entry.light_sleep != null

    return {
      ...entry,
      displayDate: formatDateShort(entry.date),
      deep_sleep: hasStages ? deep : entry.hours * 0.2,
      rem_sleep: hasStages ? rem : entry.hours * 0.25,
      light_sleep: hasStages ? light : entry.hours * 0.55,
    }
  })

  // Calculate average sleep
  const avgSleep =
    data.length > 0
      ? data.reduce((sum, e) => sum + e.hours, 0) / data.length
      : 0

  return (
    <div
      className={clsx(
        'bg-zinc-900 border border-zinc-800 rounded-xl p-5',
        className,
      )}
    >
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-medium text-zinc-300">{title}</h3>
        {!isEmpty && (
          <div className="flex items-center gap-1.5">
            <Moon size={13} className="text-indigo-400" />
            <span className="text-xs text-zinc-400">
              avg {avgSleep.toFixed(1)}h
            </span>
          </div>
        )}
      </div>

      {isEmpty ? (
        <div className="flex flex-col items-center justify-center py-10 text-center">
          <Moon size={28} className="text-zinc-600 mb-3" />
          <p className="text-sm text-zinc-400">No sleep data</p>
          <p className="text-xs text-zinc-500 mt-1">
            Track your sleep to see patterns here.
          </p>
        </div>
      ) : (
        <>
          {/* Legend */}
          <div className="flex items-center gap-4 mb-3">
            <div className="flex items-center gap-1.5">
              <div className="w-2.5 h-2.5 rounded-sm bg-indigo-500" />
              <span className="text-[10px] text-zinc-500">Deep</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-2.5 h-2.5 rounded-sm bg-violet-500" />
              <span className="text-[10px] text-zinc-500">REM</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-2.5 h-2.5 rounded-sm bg-blue-400" />
              <span className="text-[10px] text-zinc-500">Light</span>
            </div>
          </div>

          <div style={{ width: '100%', height: 220 }}>
            <ResponsiveContainer>
              <BarChart
                data={chartData}
                margin={{ top: 5, right: 5, bottom: 5, left: -15 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#27272a"
                  vertical={false}
                />
                <XAxis
                  dataKey="displayDate"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#71717a', fontSize: 10 }}
                  dy={8}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#71717a', fontSize: 10 }}
                  dx={-4}
                  tickFormatter={(v: number) => `${v}h`}
                />
                <Tooltip
                  content={<CustomTooltip />}
                  cursor={{ fill: '#27272a', opacity: 0.5 }}
                />
                <Bar
                  dataKey="deep_sleep"
                  stackId="sleep"
                  fill="#6366f1"
                  radius={[0, 0, 4, 4]}
                />
                <Bar
                  dataKey="rem_sleep"
                  stackId="sleep"
                  fill="#8b5cf6"
                />
                <Bar
                  dataKey="light_sleep"
                  stackId="sleep"
                  fill="#60a5fa"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </div>
  )
}
