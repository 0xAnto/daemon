import clsx from 'clsx'
import {
  ResponsiveContainer,
  LineChart as RechartsLineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  type TooltipProps,
} from 'recharts'
import { Card } from '../ui/Card'
import { EmptyState } from '../ui/EmptyState'
import { BarChart3 } from 'lucide-react'

interface LineChartComponentProps {
  title: string
  data: Array<Record<string, unknown>>
  x_axis: string
  y_axis: string
  color?: string
  height?: number
  show_grid?: boolean
  show_dots?: boolean
  className?: string
}

function CustomTooltip({
  active,
  payload,
  label,
}: TooltipProps<number, string>) {
  if (!active || !payload?.length) return null

  return (
    <div className="bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 shadow-xl">
      <p className="text-xs text-zinc-400 mb-1">{String(label)}</p>
      {payload.map((item, i) => (
        <p key={i} className="text-sm font-medium" style={{ color: item.color }}>
          {item.value}
        </p>
      ))}
    </div>
  )
}

export function LineChart({
  title,
  data,
  x_axis,
  y_axis,
  color = '#5c7cfa',
  height = 280,
  show_grid = true,
  show_dots = false,
  className,
}: LineChartComponentProps) {
  const hasData = data && data.length > 0

  return (
    <Card className={clsx('flex flex-col', className)}>
      <h3 className="text-sm font-medium text-zinc-300 mb-4">{title}</h3>

      {!hasData ? (
        <EmptyState
          icon={<BarChart3 size={32} />}
          title="No data yet"
          description="Data will appear here once activity is tracked."
        />
      ) : (
        <div style={{ width: '100%', height }}>
          <ResponsiveContainer>
            <RechartsLineChart
              data={data}
              margin={{ top: 5, right: 5, bottom: 5, left: -10 }}
            >
              <defs>
                <linearGradient id={`gradient-${y_axis}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={color} stopOpacity={0.2} />
                  <stop offset="100%" stopColor={color} stopOpacity={0} />
                </linearGradient>
              </defs>

              {show_grid && (
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#3f3f46"
                  vertical={false}
                />
              )}

              <XAxis
                dataKey={x_axis}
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

              <Line
                type="monotone"
                dataKey={y_axis}
                stroke={color}
                strokeWidth={2.5}
                dot={show_dots ? { fill: color, r: 3, strokeWidth: 0 } : false}
                activeDot={{ fill: color, r: 5, strokeWidth: 2, stroke: '#18181b' }}
                fill={`url(#gradient-${y_axis})`}
              />
            </RechartsLineChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  )
}
