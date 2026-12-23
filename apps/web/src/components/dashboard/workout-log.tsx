import { AskButton } from '@/components/coach/ask'
import { TypeIcon } from '@/components/session-parts'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { capitalize, formatExercise, formatMinutes, formatNumber, formatRelativeDay, workoutDate } from '@/lib/format'
import type { WorkoutRecord } from '@/types'

function summary({ duration_min, distance_km, pace_per_km }: WorkoutRecord['data']): string {
  return [
    distance_km && `${formatNumber(distance_km, 2)} km`,
    duration_min && formatMinutes(duration_min),
    pace_per_km && `${pace_per_km.replace(/\s*\/\s*km$/, '')} /km`,
  ]
    .filter(Boolean)
    .join(' · ')
}

interface WorkoutLogProps {
  title?: string
  workouts?: WorkoutRecord[]
  max_items?: number
}

export function WorkoutLog({ title = 'Recent workouts', workouts, max_items }: WorkoutLogProps) {
  if (!Array.isArray(workouts)) return null

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{title}</h2>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {workouts.length === 0 ? (
          <div className="flex flex-col items-start gap-3 text-muted-foreground">
            No workouts yet. Tell the coach what you did.
            <AskButton prompt="I did a workout today: ">Log a workout</AskButton>
          </div>
        ) : (
          <ul className="flex flex-col gap-4">
            {workouts.slice(0, max_items).map((workout) => (
              <li key={workout.id} className="flex gap-3">
                <TypeIcon type={workout.data.type} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="font-medium">{capitalize(workout.data.type)}</span>
                    <span className="shrink-0 text-muted-foreground">{formatRelativeDay(workoutDate(workout))}</span>
                  </div>
                  <p className="text-muted-foreground tabular-nums">{summary(workout.data)}</p>
                  {workout.data.exercises?.map((exercise, i) => (
                    <p key={i} className="text-muted-foreground tabular-nums">
                      {formatExercise(exercise)}
                    </p>
                  ))}
                  {workout.data.notes && <p className="text-muted-foreground">{workout.data.notes}</p>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
