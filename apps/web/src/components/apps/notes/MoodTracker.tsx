import clsx from 'clsx'
import { Smile } from 'lucide-react'
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  type TooltipProps,
} from 'recharts'

interface MoodEntry {
  date: string
  mood: number         // 1-5 scale
  label?: string       // "great", "good", "okay", "bad", "terrible"
}

interface MoodTrackerProps {
  title?: string
  entries: MoodEntry[]
  period?: '7d' | '30d' | '90d'
  className?: string
}

const moodConfig: Record<number, { emoji: string; label: string; color: string }> = {
  1: { emoji: '😢', label: 'Terrible', color: '#ef4444' },
  2: { emoji: '😟', label: 'Bad', color: '#f97316' },
  3: { emoji: '😐', label: 'Okay', color: '#eab308' },
  4: { emoji: '🙂', label: 'Good', color: '#84cc16' },
  5: { emoji: '😄', label: 'Great', color: '#22c55e' },
}

function getMoodColor(mood: number): string {
  return moodConfig[mood]?.color ?? '#71717a'
}

function formatDateShort(dateStr: string): string {
  const date = new Date(dateStr)
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

function CustomTooltip({
  active,
  payload,
}: TooltipProps<number, string>) {
  if (!active || !payload?.length) return null

  const entry = payload[0].payload as MoodEntry & { displayDate: string }
  const mood = entry.mood
  const config = moodConfig[mood]

  return (
    <div className="bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 shadow-xl">
      <p className="text-xs text-zinc-400 mb-1">{entry.displayDate}</p>
      <div className="flex items-center gap-1.5">
        <span className="text-base">{config?.emoji}</span>
        <span className="text-sm font-medium" style={{ color: config?.color }}>
          {entry.label || config?.label}
        </span>
      </div>
    </div>
  )
}

export function MoodTracker({
  title = 'Mood Tracker',
  entries,
  className,
}: MoodTrackerProps) {
  const isEmpty = !entries || entries.length === 0

  const chartData = entries.map((e) => ({
    ...e,
    displayDate: formatDateShort(e.date),
  }))

  // Calculate average mood
  const avgMood =
    entries.length > 0
      ? entries.reduce((sum, e) => sum + e.mood, 0) / entries.length
      : 0
  const avgRounded = Math.round(avgMood)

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
            <span className="text-base">{moodConfig[avgRounded]?.emoji}</span>
            <span className="text-xs text-zinc-400">avg</span>
          </div>
        )}
      </div>

      {isEmpty ? (
        <div className="flex flex-col items-center justify-center py-10 text-center">
          <Smile size={28} className="text-zinc-600 mb-3" />
          <p className="text-sm text-zinc-400">No mood data yet</p>
          <p className="text-xs text-zinc-500 mt-1">
            Track your mood daily to see patterns.
          </p>
        </div>
      ) : (
        <>
          {/* Mood dots row */}
          <div className="flex items-center justify-between gap-1 mb-4">
            {entries.map((entry, i) => (
              <div key={i} className="flex flex-col items-center gap-1">
                <span className="text-lg">{moodConfig[entry.mood]?.emoji}</span>
                <span className="text-[10px] text-zinc-500">
                  {new Date(entry.date).toLocaleDateString('en-US', {
                    weekday: 'short',
                  })}
                </span>
              </div>
            ))}
          </div>

          {/* Area chart */}
          <div style={{ width: '100%', height: 160 }}>
            <ResponsiveContainer>
              <AreaChart
                data={chartData}
                margin={{ top: 5, right: 5, bottom: 5, left: -20 }}
              >
                <defs>
                  <linearGradient id="moodGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#f59e0b" stopOpacity={0.3} />
                    <stop offset="100%" stopColor="#f59e0b" stopOpacity={0} />
                  </linearGradient>
                </defs>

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
                  domain={[1, 5]}
                  ticks={[1, 2, 3, 4, 5]}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#71717a', fontSize: 10 }}
                />

                <Tooltip content={<CustomTooltip />} cursor={{ stroke: '#52525b' }} />

                <Area
                  type="monotone"
                  dataKey="mood"
                  stroke="#f59e0b"
                  strokeWidth={2.5}
                  fill="url(#moodGradient)"
                  dot={(props: Record<string, unknown>) => {
                    const { cx, cy, payload } = props as {
                      cx: number
                      cy: number
                      payload: MoodEntry
                    }
                    return (
                      <circle
                        key={`${cx}-${cy}`}
                        cx={cx}
                        cy={cy}
                        r={4}
                        fill={getMoodColor(payload.mood)}
                        stroke="#18181b"
                        strokeWidth={2}
                      />
                    )
                  }}
                  activeDot={{
                    r: 6,
                    stroke: '#18181b',
                    strokeWidth: 2,
                  }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </div>
  )
}
