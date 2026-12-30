import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { formatNumber } from '@/lib/format'
import type { Split } from '@/types'

const PREVIEW = 10
/** The pace of a shorter part means nothing. */
const MIN_KM = 0.1

const pace = (sec: number) => {
  const total = Math.round(sec)
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

/** One row for each kilometer. The bar shows the speed, so that a longer bar is faster. */
export function Splits({ splits }: { splits: Split[] }) {
  const [showAll, setShowAll] = useState(false)
  const rows = splits.filter((s) => s.km >= MIN_KM && s.sec > 0).map((s) => ({ ...s, pace: s.sec / s.km }))
  if (rows.length === 0) return null
  const fastest = Math.min(...rows.map((r) => r.pace))
  const hasHeartRate = rows.some((r) => r.hr)

  return (
    <div className="grid justify-items-start gap-2">
      <table className="w-full text-sm tabular-nums">
        <caption className="sr-only">Pace for each kilometer</caption>
        <thead className="text-xs text-muted-foreground">
          <tr>
            <th className="w-8 pb-1 text-left font-normal">Km</th>
            <td />
            <th className="w-16 pb-1 text-right font-normal">Min/km</th>
            {hasHeartRate && <th className="w-14 pb-1 text-right font-normal">Bpm</th>}
          </tr>
        </thead>
        <tbody>
          {(showAll ? rows : rows.slice(0, PREVIEW)).map((row, i) => (
            <tr key={i} className="hover:bg-muted/60">
              <th className="py-0.5 text-left font-normal text-muted-foreground">{row.km < 1 ? formatNumber(row.km, 2) : i + 1}</th>
              <td className="px-1" aria-hidden>
                <div className="h-1.5 rounded-r-sm bg-done/70" style={{ width: `${(fastest / row.pace) * 100}%` }} />
              </td>
              <td className="text-right font-medium">{pace(row.pace)}</td>
              {hasHeartRate && <td className="text-right text-muted-foreground">{row.hr ? Math.round(row.hr) : '–'}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > PREVIEW && (
        <Button variant="outline" size="sm" onClick={() => setShowAll(!showAll)}>
          {showAll ? 'Show fewer splits' : `Show all ${rows.length} splits`}
        </Button>
      )}
    </div>
  )
}
