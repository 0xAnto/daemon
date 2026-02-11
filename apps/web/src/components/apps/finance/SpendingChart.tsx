import clsx from 'clsx'
import { PieChart as PieChartIcon } from 'lucide-react'
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  type TooltipProps,
} from 'recharts'

interface SpendingDataItem {
  label: string
  amount: number
  color?: string
}

interface SpendingChartProps {
  title?: string
  data: SpendingDataItem[]
  chart_type?: 'pie' | 'bar'
  currency?: string
  className?: string
}

const defaultColors = [
  '#8b5cf6', // violet
  '#06b6d4', // cyan
  '#f59e0b', // amber
  '#10b981', // emerald
  '#ef4444', // red
  '#ec4899', // pink
  '#3b82f6', // blue
  '#f97316', // orange
]

function formatCurrency(amount: number, currency: string): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount)
}

function BarTooltip({
  active,
  payload,
  currency,
}: TooltipProps<number, string> & { currency: string }) {
  if (!active || !payload?.length) return null

  const item = payload[0]
  return (
    <div className="bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 shadow-xl">
      <p className="text-xs text-zinc-400 mb-0.5">{String(item.payload?.label)}</p>
      <p className="text-sm font-medium" style={{ color: item.color }}>
        {formatCurrency(item.value as number, currency)}
      </p>
    </div>
  )
}

function PieTooltip({
  active,
  payload,
  currency,
}: TooltipProps<number, string> & { currency: string }) {
  if (!active || !payload?.length) return null

  const item = payload[0]
  const total = (item.payload as { total?: number })?.total || 0
  const percent = total > 0 ? ((item.value as number) / total) * 100 : 0

  return (
    <div className="bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 shadow-xl">
      <p className="text-xs text-zinc-400 mb-0.5">{String(item.name)}</p>
      <p className="text-sm font-medium" style={{ color: item.payload?.fill }}>
        {formatCurrency(item.value as number, currency)}
      </p>
      <p className="text-[10px] text-zinc-500">{percent.toFixed(1)}%</p>
    </div>
  )
}

export function SpendingChart({
  title = 'Spending',
  data,
  chart_type = 'pie',
  currency = 'USD',
  className,
}: SpendingChartProps) {
  const isEmpty = !data || data.length === 0
  const total = data.reduce((sum, d) => sum + d.amount, 0)

  const chartData = data.map((item, i) => ({
    ...item,
    fill: item.color || defaultColors[i % defaultColors.length],
    total,
  }))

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
          <span className="text-xs text-zinc-500">
            {formatCurrency(total, currency)} total
          </span>
        )}
      </div>

      {isEmpty ? (
        <div className="flex flex-col items-center justify-center py-10 text-center">
          <PieChartIcon size={28} className="text-zinc-600 mb-3" />
          <p className="text-sm text-zinc-400">No spending data</p>
          <p className="text-xs text-zinc-500 mt-1">
            Spending breakdown will appear here.
          </p>
        </div>
      ) : chart_type === 'pie' ? (
        <div className="flex items-center gap-6">
          {/* Pie chart */}
          <div style={{ width: 180, height: 180 }} className="shrink-0">
            <ResponsiveContainer>
              <PieChart>
                <Pie
                  data={chartData}
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={80}
                  paddingAngle={3}
                  dataKey="amount"
                  nameKey="label"
                  strokeWidth={0}
                >
                  {chartData.map((entry, i) => (
                    <Cell key={i} fill={entry.fill} />
                  ))}
                </Pie>
                <Tooltip content={<PieTooltip currency={currency} />} />
              </PieChart>
            </ResponsiveContainer>
          </div>

          {/* Legend */}
          <div className="flex flex-col gap-2 flex-1 min-w-0">
            {chartData.map((item, i) => {
              const percent = total > 0 ? (item.amount / total) * 100 : 0
              return (
                <div key={i} className="flex items-center gap-2">
                  <div
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: item.fill }}
                  />
                  <span className="text-xs text-zinc-300 truncate flex-1">
                    {item.label}
                  </span>
                  <span className="text-[10px] text-zinc-500 tabular-nums shrink-0">
                    {percent.toFixed(0)}%
                  </span>
                  <span className="text-xs text-zinc-400 tabular-nums shrink-0 font-medium">
                    {formatCurrency(item.amount, currency)}
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      ) : (
        /* Bar chart */
        <div style={{ width: '100%', height: 250 }}>
          <ResponsiveContainer>
            <BarChart
              data={chartData}
              margin={{ top: 5, right: 5, bottom: 5, left: -10 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="#27272a"
                vertical={false}
              />
              <XAxis
                dataKey="label"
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
                tickFormatter={(v: number) => formatCurrency(v, currency)}
              />
              <Tooltip
                content={<BarTooltip currency={currency} />}
                cursor={{ fill: '#27272a', opacity: 0.5 }}
              />
              <Bar dataKey="amount" radius={[6, 6, 0, 0]}>
                {chartData.map((entry, i) => (
                  <Cell key={i} fill={entry.fill} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  )
}
