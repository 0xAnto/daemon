import { useState } from 'react'
import { ChartCard } from '@/components/dashboard/chart-card'
import { toPoint } from '@/components/dashboard/series-chart'
import { TrendChart } from '@/components/dashboard/trend-chart'
import { Button } from '@/components/ui/button'
import { addDays, formatNumber } from '@/lib/format'

interface ProgressChartProps {
  title?: string
  metrics?: { label: string; unit?: string; data: { date: string; value: number }[] }[]
  period?: string
}

const periods = [
  { id: '7d', days: 7 },
  { id: '30d', days: 30 },
  { id: '90d', days: 90 },
]

/** One small chart for each metric, because metrics can have different units. */
export function ProgressChart({ title = 'Progress', metrics, period = '30d' }: ProgressChartProps) {
  const [selected, setSelected] = useState(period)
  if (!Array.isArray(metrics)) return null

  const days = periods.find((p) => p.id === selected)?.days ?? 30
  const start = addDays(new Date(), 1 - days).getTime()
  const series = metrics.map((metric) => ({
    ...metric,
    points: metric.data.map((d) => toPoint(d.date, d.value)).filter((p) => (p.time ?? start) >= start),
  }))

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-1" role="group" aria-label="Period">
        {periods.map(({ id, days }) => (
          <Button
            key={id}
            size="sm"
            variant={id === selected ? 'secondary' : 'ghost'}
            aria-pressed={id === selected}
            onClick={() => setSelected(id)}
          >
            Last {days} days
          </Button>
        ))}
      </div>
      <ChartCard
        title={title}
        table={{
          columns: ['Metric', 'Date', 'Value'],
          rows: series.flatMap((s) => s.points.map((p) => [s.label, p.label, `${formatNumber(p.value)} ${s.unit ?? ''}`])),
        }}
        empty="No data in this period."
      >
        <div className="grid gap-6 md:grid-cols-2">
          {series.map(({ label, unit, points }) => (
            <section key={label} className="min-w-0">
              <h3 className="mb-2 font-medium">{label}</h3>
              <TrendChart kind="line" name={label} points={points} unit={unit} className="aspect-auto h-44 w-full" />
            </section>
          ))}
        </div>
      </ChartCard>
    </div>
  )
}
