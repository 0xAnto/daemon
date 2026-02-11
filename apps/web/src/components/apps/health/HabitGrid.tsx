import { useMemo } from 'react'
import clsx from 'clsx'
import { Grid3X3 } from 'lucide-react'

interface HabitData {
  date: string
  completed: boolean
}

interface Habit {
  name: string
  icon?: string
  data: HabitData[]
}

interface HabitGridProps {
  title?: string
  habits: Habit[]
  period?: '30d' | '90d'
  className?: string
}

const habitColors = [
  { filled: 'bg-emerald-500', empty: 'bg-emerald-500/10' },
  { filled: 'bg-cyan-500', empty: 'bg-cyan-500/10' },
  { filled: 'bg-amber-500', empty: 'bg-amber-500/10' },
  { filled: 'bg-violet-500', empty: 'bg-violet-500/10' },
  { filled: 'bg-rose-500', empty: 'bg-rose-500/10' },
  { filled: 'bg-blue-500', empty: 'bg-blue-500/10' },
]

function generateDateRange(days: number): string[] {
  const dates: string[] = []
  const now = new Date()
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now)
    d.setDate(d.getDate() - i)
    dates.push(d.toISOString().split('T')[0])
  }
  return dates
}

export function HabitGrid({
  title = 'Habits',
  habits,
  period = '30d',
  className,
}: HabitGridProps) {
  const isEmpty = !habits || habits.length === 0
  const days = period === '90d' ? 90 : 30

  const dateRange = useMemo(() => generateDateRange(days), [days])

  // Build lookup maps for each habit
  const habitLookups = useMemo(() => {
    return habits.map((habit) => {
      const map = new Map<string, boolean>()
      habit.data.forEach((d) => map.set(d.date, d.completed))
      return map
    })
  }, [habits])

  // Calculate streaks
  const streaks = useMemo(() => {
    return habits.map((habit) => {
      let streak = 0
      const sorted = [...habit.data]
        .filter((d) => d.completed)
        .map((d) => d.date)
        .sort()
        .reverse()

      if (sorted.length === 0) return 0

      const today = new Date().toISOString().split('T')[0]
      let checkDate = today

      for (const date of sorted) {
        if (date === checkDate) {
          streak++
          const prev = new Date(checkDate)
          prev.setDate(prev.getDate() - 1)
          checkDate = prev.toISOString().split('T')[0]
        } else {
          break
        }
      }
      return streak
    })
  }, [habits])

  return (
    <div
      className={clsx(
        'bg-zinc-900 border border-zinc-800 rounded-xl p-5',
        className,
      )}
    >
      <h3 className="text-sm font-medium text-zinc-300 mb-4">{title}</h3>

      {isEmpty ? (
        <div className="flex flex-col items-center justify-center py-10 text-center">
          <Grid3X3 size={28} className="text-zinc-600 mb-3" />
          <p className="text-sm text-zinc-400">No habits tracked</p>
          <p className="text-xs text-zinc-500 mt-1">
            Add habits to start tracking your consistency.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {habits.map((habit, habitIdx) => {
            const lookup = habitLookups[habitIdx]
            const color = habitColors[habitIdx % habitColors.length]
            const completedCount = habit.data.filter((d) => d.completed).length
            const streak = streaks[habitIdx]

            return (
              <div key={habitIdx} className="flex flex-col gap-2">
                {/* Habit header */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {habit.icon && (
                      <span className="text-sm">{habit.icon}</span>
                    )}
                    <span className="text-xs font-medium text-zinc-300">
                      {habit.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    {streak > 0 && (
                      <span className="text-[10px] text-amber-400 font-medium">
                        {streak}d streak
                      </span>
                    )}
                    <span className="text-[10px] text-zinc-500 tabular-nums">
                      {completedCount}/{dateRange.length}
                    </span>
                  </div>
                </div>

                {/* Grid */}
                <div className="flex flex-wrap gap-[3px]">
                  {dateRange.map((date) => {
                    const completed = lookup.get(date) ?? false
                    return (
                      <div
                        key={date}
                        className={clsx(
                          'w-3 h-3 rounded-[3px] transition-colors',
                          completed ? color.filled : color.empty,
                        )}
                        title={`${date}: ${completed ? 'Done' : 'Missed'}`}
                      />
                    )
                  })}
                </div>
              </div>
            )
          })}

          {/* Date labels */}
          <div className="flex items-center justify-between mt-1">
            <span className="text-[10px] text-zinc-500">
              {new Date(dateRange[0]).toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
              })}
            </span>
            <span className="text-[10px] text-zinc-500">Today</span>
          </div>
        </div>
      )}
    </div>
  )
}
