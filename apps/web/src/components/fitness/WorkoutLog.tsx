import clsx from 'clsx'
import { Card } from '../ui/Card'
import { Badge } from '../ui/Badge'
import { EmptyState } from '../ui/EmptyState'
import {
  Dumbbell,
  Bike,
  Footprints,
  Waves,
  Activity,
  Clock,
  Flame,
  MapPin,
  type LucideIcon,
} from 'lucide-react'

interface Workout {
  id: string
  type: string
  duration_minutes: number
  distance_km?: number
  calories?: number
  notes?: string
  logged_at: string
}

interface WorkoutLogProps {
  title?: string
  workouts: Workout[]
  max_items?: number
  className?: string
}

const workoutIconMap: Record<string, LucideIcon> = {
  running: Footprints,
  run: Footprints,
  cycling: Bike,
  cycle: Bike,
  bike: Bike,
  swimming: Waves,
  swim: Waves,
  strength: Dumbbell,
  weights: Dumbbell,
  lifting: Dumbbell,
  workout: Activity,
}

const workoutColorMap: Record<string, string> = {
  running: 'text-emerald-400 bg-emerald-500/10',
  run: 'text-emerald-400 bg-emerald-500/10',
  cycling: 'text-blue-400 bg-blue-500/10',
  cycle: 'text-blue-400 bg-blue-500/10',
  bike: 'text-blue-400 bg-blue-500/10',
  swimming: 'text-cyan-400 bg-cyan-500/10',
  swim: 'text-cyan-400 bg-cyan-500/10',
  strength: 'text-purple-400 bg-purple-500/10',
  weights: 'text-purple-400 bg-purple-500/10',
  lifting: 'text-purple-400 bg-purple-500/10',
}

function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return h > 0 ? `${h}h ${m}m` : `${m}m`
}

function formatPace(durationMinutes: number, distanceKm: number): string {
  if (distanceKm <= 0) return ''
  const paceMin = durationMinutes / distanceKm
  const m = Math.floor(paceMin)
  const s = Math.round((paceMin - m) * 60)
  return `${m}:${s.toString().padStart(2, '0')} /km`
}

function formatRelativeTime(timestamp: string): string {
  try {
    const date = new Date(timestamp)
    const now = new Date()
    const diffMs = now.getTime() - date.getTime()
    const diffHours = Math.floor(diffMs / 3600000)
    const diffDays = Math.floor(diffMs / 86400000)

    if (diffHours < 1) return 'just now'
    if (diffHours < 24) return `${diffHours}h ago`
    if (diffDays === 1) return 'yesterday'
    if (diffDays < 7) return `${diffDays} days ago`
    if (diffDays < 30) return `${Math.floor(diffDays / 7)}w ago`

    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  } catch {
    return timestamp
  }
}

export function WorkoutLog({
  title = 'Recent Workouts',
  workouts,
  max_items,
  className,
}: WorkoutLogProps) {
  const displayWorkouts = max_items ? workouts.slice(0, max_items) : workouts

  return (
    <Card className={clsx('flex flex-col', className)}>
      <h3 className="text-sm font-medium text-zinc-300 mb-4">{title}</h3>

      {workouts.length === 0 ? (
        <EmptyState
          icon={<Dumbbell size={28} />}
          title="No workouts yet"
          description="Log your first workout to see it here."
        />
      ) : (
        <div className="flex flex-col gap-1">
          {displayWorkouts.map((workout) => {
            const typeLower = workout.type.toLowerCase()
            const IconComponent = workoutIconMap[typeLower] || Activity
            const colorClass = workoutColorMap[typeLower] || 'text-zinc-400 bg-zinc-800'
            const isRun = typeLower === 'running' || typeLower === 'run'

            return (
              <div
                key={workout.id}
                className="flex items-center gap-3 rounded-lg px-3 py-3 hover:bg-zinc-800/30 transition-colors duration-100"
              >
                <div className={clsx('shrink-0 rounded-lg p-2.5', colorClass)}>
                  <IconComponent size={18} />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-zinc-200 capitalize">
                      {workout.type}
                    </span>
                    {workout.notes && (
                      <span className="text-xs text-zinc-500 truncate max-w-[120px]">
                        {workout.notes}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3 mt-1">
                    <span className="inline-flex items-center gap-1 text-xs text-zinc-500">
                      <Clock size={11} />
                      {formatDuration(workout.duration_minutes)}
                    </span>

                    {workout.distance_km != null && workout.distance_km > 0 && (
                      <span className="inline-flex items-center gap-1 text-xs text-zinc-500">
                        <MapPin size={11} />
                        {workout.distance_km.toFixed(1)} km
                      </span>
                    )}

                    {isRun && workout.distance_km != null && workout.distance_km > 0 && (
                      <Badge size="sm" variant="info">
                        {formatPace(workout.duration_minutes, workout.distance_km)}
                      </Badge>
                    )}

                    {workout.calories != null && workout.calories > 0 && (
                      <span className="inline-flex items-center gap-1 text-xs text-zinc-500">
                        <Flame size={11} />
                        {workout.calories} cal
                      </span>
                    )}
                  </div>
                </div>

                <span className="text-xs text-zinc-600 shrink-0">
                  {formatRelativeTime(workout.logged_at)}
                </span>
              </div>
            )
          })}
        </div>
      )}
    </Card>
  )
}
