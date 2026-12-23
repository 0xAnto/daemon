import { useState } from 'react'
import { ChartCard } from '@/components/dashboard/chart-card'
import { TrendChart } from '@/components/dashboard/trend-chart'
import { Button } from '@/components/ui/button'
import { formatDay, formatNumber, parseDate } from '@/lib/format'
import type { LiftHistory } from '@/types'

const PREVIEW = 4

const kg = (value?: number) => (value === undefined ? '–' : `${formatNumber(value)} kg`)

export function StrengthProgress({ title = 'Strength', lifts }: { title?: string; lifts?: LiftHistory[] }) {
  const [showAll, setShowAll] = useState(false)
  if (!Array.isArray(lifts)) return null
  const visible = showAll ? lifts : lifts.slice(0, PREVIEW)

  return (
    <ChartCard
      title={title}
      description="Estimated one-rep maximum (1RM) for each lift. Repetitions for exercises with body weight only."
      table={{
        columns: ['Lift', 'Date', 'Estimated 1RM', 'Top set', 'Volume'],
        rows: lifts.flatMap((lift) =>
          lift.history.toReversed().map((h) => [
            lift.exercise,
            formatDay(h.date),
            kg(h.e1rmKg),
            h.topWeightKg ? `${h.topReps} × ${kg(h.topWeightKg)}` : `${h.topReps} reps`,
            h.volumeKg > 0 ? kg(h.volumeKg) : '–',
          ]),
        ),
      }}
      empty="No strength work yet. Log a lift with its sets, reps, and weight to see the trend."
    >
      <div className="grid gap-x-8 gap-y-6 md:grid-cols-2">
        {visible.map((lift) => (
          <LiftTrend key={lift.exercise} lift={lift} />
        ))}
      </div>
      {lifts.length > PREVIEW && (
        <Button variant="outline" className="self-start" onClick={() => setShowAll(!showAll)}>
          {showAll ? 'Show fewer lifts' : `Show all ${lifts.length} lifts`}
        </Button>
      )}
    </ChartCard>
  )
}

function LiftTrend({ lift: { exercise, best, history } }: { lift: LiftHistory }) {
  const hasLoad = best.e1rmKg !== undefined
  const points = history.flatMap((h) => {
    const value = hasLoad ? h.e1rmKg : h.topReps
    return value === undefined ? [] : [{ label: formatDay(h.date), time: parseDate(h.date).getTime(), value }]
  })

  return (
    <section className="min-w-0">
      <h3 className="font-medium">{exercise}</h3>
      <p className="mt-1 text-2xl font-semibold">{hasLoad ? kg(best.e1rmKg) : `${best.reps} reps`}</p>
      <p className="mb-3 text-muted-foreground">
        Best{best.weightKg ? `: ${best.reps} × ${kg(best.weightKg)}` : ''} on {formatDay(best.date)}
      </p>
      {points.length > 1 ? (
        <TrendChart
          kind="line"
          name={hasLoad ? `${exercise}, estimated 1RM` : `${exercise}, repetitions`}
          points={points}
          unit={hasLoad ? 'kg' : 'reps'}
          className="aspect-auto h-36 w-full"
        />
      ) : (
        <p className="text-muted-foreground">Log this lift again to see a trend.</p>
      )}
    </section>
  )
}
