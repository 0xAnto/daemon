import { ChartCard } from '@/components/dashboard/chart-card'
import { TrendChart, type TrendPoint } from '@/components/dashboard/trend-chart'
import { capitalize, formatDay, formatNumber, parseDate } from '@/lib/format'

export interface SeriesChartProps {
  kind: 'line' | 'bar'
  title?: string
  description?: string
  data?: Record<string, unknown>[]
  x_axis?: string
  y_axis?: string
  unit?: string
}

/** Reads one point. ISO dates get a time and a short label. */
export function toPoint(x: unknown, y: unknown): TrendPoint {
  const text = String(x)
  const isDate = /^\d{4}-\d{2}-\d{2}/.test(text)
  return isDate
    ? { label: formatDay(text), time: parseDate(text).getTime(), value: Number(y) }
    : { label: text, value: Number(y) }
}

export function SeriesChart({ kind, title, description, data, x_axis = 'date', y_axis = 'value', unit = '' }: SeriesChartProps) {
  if (!Array.isArray(data)) return null
  const name = title ?? capitalize(y_axis)
  const points = data.map((row) => toPoint(row[x_axis], row[y_axis])).filter((p) => Number.isFinite(p.value))

  return (
    <ChartCard
      title={name}
      description={description}
      table={{
        columns: [capitalize(x_axis), unit ? `Value (${unit})` : 'Value'],
        rows: points.map((p) => [p.label, formatNumber(p.value)]),
      }}
      empty="No data yet."
    >
      <TrendChart kind={kind} name={name} points={points} unit={unit} className="aspect-auto h-64 w-full" />
    </ChartCard>
  )
}
