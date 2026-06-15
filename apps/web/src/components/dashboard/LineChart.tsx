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
    <div className="rounded-lg border border-white/10 bg-[#141417] px-3 py-2 shadow-xl">
      <p className="mb-1 font-mono text-[10px] uppercase tracking-wider text-zinc-500">{String(label)}</p>
      {payload.map((item, i) => (
        <p key={i} className="font-mono text-sm font-medium tabular-nums text-zinc-100">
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
  color = '#d4d4d8',
  height = 280,
  show_grid = true,
  show_dots = false,
  className,
}: LineChartComponentProps) {
  const hasData = data && data.length > 0

  return (
    <Card className={clsx('flex flex-col', className)}>
      <h3 className="mb-4 font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-zinc-500">{title}</h3>

      {!hasData ? null : (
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
