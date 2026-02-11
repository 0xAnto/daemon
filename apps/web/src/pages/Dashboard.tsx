import { useEffect, useState } from 'react'
import { Activity, Clock, Flame, TrendingUp, Dumbbell } from 'lucide-react'
import { api } from '@/lib/api'
import { DynamicRenderer } from '@/components/registry/DynamicRenderer'
import type { WorkoutRecord, UISchema } from '@/types'

// Fitness UISchema for the dashboard - rendered by DynamicRenderer
// Uses registered component names from the component registry (snake_case)
export const fitnessSchema: UISchema = {
  version: '1.0',
  mode: 'dashboard',
  layout: {
    type: 'stack',
    children: [
      {
        type: 'row',
        children: [
          {
            id: 'stat-workouts',
            component: 'metric_card',
            props: {
              label: 'Total Workouts',
              icon: 'dumbbell',
              color: 'indigo',
            },
            data_source: {
              skill_id: 'fitness',
              entity_type: 'workout',
              query: { aggregate: 'count' },
            },
          },
          {
            id: 'stat-duration',
            component: 'metric_card',
            props: {
              label: 'Total Minutes',
              icon: 'clock',
              color: 'emerald',
            },
            data_source: {
              skill_id: 'fitness',
              entity_type: 'workout',
              query: { aggregate: 'sum', field: 'duration_minutes' },
            },
          },
          {
            id: 'stat-calories',
            component: 'metric_card',
            props: {
              label: 'Calories Burned',
              icon: 'flame',
              color: 'orange',
            },
            data_source: {
              skill_id: 'fitness',
              entity_type: 'workout',
              query: { aggregate: 'sum', field: 'calories' },
            },
          },
        ],
        props: { gap: 4 },
      },
      {
        id: 'recent-workouts',
        component: 'data_table',
        props: {
          title: 'Recent Workouts',
          columns: ['type', 'duration_minutes', 'distance_km', 'calories', 'logged_at'],
        },
        data_source: {
          skill_id: 'fitness',
          entity_type: 'workout',
          query: { limit: 10, sort: '-logged_at' },
        },
      },
    ],
  },
  persistent_chat: true,
  theme_hints: {
    accent_color: 'indigo',
    density: 'normal',
  },
}

// Stat card icons mapping
const iconMap: Record<string, typeof Activity> = {
  dumbbell: Dumbbell,
  clock: Clock,
  flame: Flame,
  trending: TrendingUp,
}

const colorMap: Record<string, { bg: string; text: string; border: string }> = {
  indigo: {
    bg: 'bg-daemon-500/10',
    text: 'text-daemon-400',
    border: 'border-daemon-500/20',
  },
  emerald: {
    bg: 'bg-emerald-500/10',
    text: 'text-emerald-400',
    border: 'border-emerald-500/20',
  },
  orange: {
    bg: 'bg-orange-500/10',
    text: 'text-orange-400',
    border: 'border-orange-500/20',
  },
}

function StatCard({
  label,
  value,
  icon,
  color,
}: {
  label: string
  value: string | number
  icon: string
  color: string
}) {
  const Icon = iconMap[icon] ?? Activity
  const colors = colorMap[color] ?? colorMap.indigo

  return (
    <div className="rounded-xl border border-zinc-800/60 bg-zinc-900/60 p-5 flex-1">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-zinc-500 uppercase tracking-wider">{label}</p>
        <div className={`rounded-lg p-2 ${colors.bg} ${colors.border} border`}>
          <Icon className={`h-4 w-4 ${colors.text}`} />
        </div>
      </div>
      <p className="text-2xl font-bold text-zinc-100 mt-3 font-mono">{value}</p>
    </div>
  )
}

function formatDate(dateStr: string): string {
  try {
    const d = new Date(dateStr)
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
  } catch {
    return dateStr
  }
}

export default function DashboardPage() {
  const [workouts, setWorkouts] = useState<WorkoutRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api
      .getWorkouts()
      .then(setWorkouts)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [])

  // Compute stats from real data
  const totalWorkouts = workouts.length
  const totalMinutes = workouts.reduce((sum, w) => sum + Number(w.data?.duration_min ?? 0), 0)
  const totalCalories = workouts.reduce((sum, w) => sum + Number(w.data?.calories ?? 0), 0)

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-5xl mx-auto px-6 py-6">
        {/* Header */}
        <header className="mb-6">
          <h1 className="text-xl font-semibold text-zinc-100">Your Dashboard</h1>
          <p className="text-sm text-zinc-500 mt-1">Fitness overview powered by skill data</p>
        </header>

        {loading ? (
          <div className="space-y-4">
            <div className="flex gap-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="flex-1 h-28 rounded-xl bg-zinc-900/60 animate-pulse" />
              ))}
            </div>
            <div className="h-64 rounded-xl bg-zinc-900/60 animate-pulse" />
          </div>
        ) : error ? (
          <div className="rounded-xl border border-red-500/20 bg-red-500/5 p-6 text-center">
            <p className="text-sm text-red-400">Failed to load dashboard data</p>
            <p className="text-xs text-zinc-500 mt-1">{error}</p>
          </div>
        ) : (
          <>
            {/* Stats Row */}
            <div className="flex gap-4 mb-6">
              <StatCard label="Total Workouts" value={totalWorkouts} icon="dumbbell" color="indigo" />
              <StatCard label="Total Minutes" value={totalMinutes} icon="clock" color="emerald" />
              <StatCard label="Calories Burned" value={totalCalories || '--'} icon="flame" color="orange" />
            </div>

            {/* Schema-driven dynamic section (rendered by DynamicRenderer with registered components) */}
            <DynamicRenderer
              schema={{
                ...fitnessSchema,
                layout: {
                  type: 'stack',
                  children: [fitnessSchema.layout.children[1]],
                },
              }}
              data={{
                'recent-workouts': {
                  title: 'Recent Workouts',
                  columns: ['type', 'duration_minutes', 'distance_km', 'calories', 'logged_at'],
                  rows: workouts.map((w) => ({
                    type: String(w.data?.type ?? 'workout'),
                    duration_minutes: `${w.data?.duration_min ?? 0} min`,
                    distance_km: w.data?.distance_km ? `${w.data.distance_km} km` : '--',
                    calories: String(w.data?.calories ?? '--'),
                    logged_at: formatDate(String(w.data?.date ?? w.createdAt ?? '')),
                  })),
                },
              }}
              className="mb-6"
            />

            {/* Static workouts table (reliable fallback) */}
            <div className="rounded-xl border border-zinc-800/60 bg-zinc-900/60 overflow-hidden">
              <div className="px-5 py-4 border-b border-zinc-800/60">
                <h2 className="text-sm font-semibold text-zinc-200 flex items-center gap-2">
                  <Activity className="h-4 w-4 text-daemon-400" />
                  Workout History
                </h2>
              </div>

              {workouts.length === 0 ? (
                <div className="p-8 text-center">
                  <p className="text-sm text-zinc-500">No workouts logged yet</p>
                  <p className="text-xs text-zinc-600 mt-1">
                    Tell Daemon about your workouts in chat
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-zinc-800/40">
                        <th className="text-left px-5 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                          Type
                        </th>
                        <th className="text-left px-5 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                          Duration
                        </th>
                        <th className="text-left px-5 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                          Distance
                        </th>
                        <th className="text-left px-5 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                          Calories
                        </th>
                        <th className="text-left px-5 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                          Date
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800/30">
                      {workouts.map((workout) => (
                        <tr
                          key={workout.id}
                          className="hover:bg-zinc-800/20 transition-colors"
                        >
                          <td className="px-5 py-3 text-zinc-200 font-medium capitalize">
                            {String(workout.data?.type ?? 'workout')}
                          </td>
                          <td className="px-5 py-3 text-zinc-400 font-mono">
                            {workout.data?.duration_min ?? 0} min
                          </td>
                          <td className="px-5 py-3 text-zinc-400 font-mono">
                            {workout.data?.distance_km
                              ? `${workout.data.distance_km} km`
                              : '--'}
                          </td>
                          <td className="px-5 py-3 text-zinc-400 font-mono">
                            {String(workout.data?.calories ?? '--')}
                          </td>
                          <td className="px-5 py-3 text-zinc-500 text-xs">
                            {formatDate(String(workout.data?.date ?? workout.createdAt ?? ''))}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
