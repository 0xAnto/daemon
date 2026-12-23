import { Bar, BarChart, CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { formatDay, formatNumber } from '@/lib/format'

export interface TrendPoint {
  label: string
  value: number
  /** Milliseconds. With a time on each point, a line chart has a true time axis. */
  time?: number
}

interface TrendChartProps {
  kind: 'line' | 'bar'
  name: string
  points: TrendPoint[]
  unit?: string
  className?: string
}

/** One series in one color. Show more series as more charts. */
export function TrendChart({ kind, name, points, unit = '', className }: TrendChartProps) {
  const config: ChartConfig = {
    value: { label: name, theme: { light: 'var(--chart-3)', dark: 'var(--chart-2)' } },
  }
  const Chart = kind === 'bar' ? BarChart : LineChart
  const hasTimeAxis = kind === 'line' && points.every((p) => p.time !== undefined)

  return (
    <ChartContainer config={config} className={className} role="img" aria-label={`${name}, ${points.length} points`}>
      <Chart accessibilityLayer data={points} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} />
        {hasTimeAxis ? (
          <XAxis
            dataKey="time"
            type="number"
            scale="time"
            domain={['dataMin', 'dataMax']}
            tickFormatter={(time: number) => formatDay(new Date(time))}
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            minTickGap={24}
            padding={{ left: 8, right: 8 }}
          />
        ) : (
          <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={24} />
        )}
        <YAxis
          width="auto"
          tickLine={false}
          axisLine={false}
          tickCount={4}
          domain={kind === 'bar' ? [0, 'auto'] : ['auto', 'auto']}
          tickFormatter={(value: number) => formatNumber(value)}
        />
        <ChartTooltip
          isAnimationActive={false}
          cursor={kind === 'bar' ? { fill: 'var(--muted)' } : true}
          content={
            <ChartTooltipContent
              hideLabel
              formatter={(value, _name, item) => (
                <div className="grid gap-0.5">
                  <span className="font-medium">
                    {formatNumber(Number(value))} {unit}
                  </span>
                  <span className="text-muted-foreground">{item.payload.label}</span>
                </div>
              )}
            />
          }
        />
        {kind === 'bar' ? (
          <Bar dataKey="value" fill="var(--color-value)" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
        ) : (
          <Line
            dataKey="value"
            type="linear"
            stroke="var(--color-value)"
            strokeWidth={2}
            dot={points.length > 20 ? false : { r: 4, fill: 'var(--color-value)', stroke: 'var(--card)', strokeWidth: 2 }}
            activeDot={{ r: 5, stroke: 'var(--card)', strokeWidth: 2 }}
            isAnimationActive={false}
          />
        )}
      </Chart>
    </ChartContainer>
  )
}
