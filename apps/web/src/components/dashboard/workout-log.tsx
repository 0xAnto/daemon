import { ChevronDown } from 'lucide-react'
import { AskButton } from '@/components/coach/ask'
import { TypeIcon } from '@/components/session-parts'
import { Splits } from '@/components/splits'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { capitalize, formatExercise, formatHeartRate, formatMinutes, formatNumber, formatPace, formatRelativeDay, workoutDate } from '@/lib/format'
import type { WorkoutRecord } from '@/types'

function summary({ type, duration_min, distance_km, pace_per_km, avg_hr, elevation_m }: WorkoutRecord['data']): string {
  return [
    distance_km && `${formatNumber(distance_km, 2)} km`,
    duration_min && formatMinutes(duration_min),
    pace_per_km && formatPace(pace_per_km, type),
    avg_hr && formatHeartRate(avg_hr),
    elevation_m && `${formatNumber(elevation_m, 0)} m climb`,
  ]
    .filter((part) => typeof part === 'string')
    .map((part) => part.replaceAll(' ', '\u00a0'))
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
                    <span className="font-medium">{workout.data.title || capitalize(workout.data.type)}</span>
                    <span className="shrink-0 text-muted-foreground">{formatRelativeDay(workoutDate(workout))}</span>
                  </div>
                  <p className="text-muted-foreground tabular-nums">{summary(workout.data)}</p>
                  {workout.data.exercises?.map((exercise, i) => (
                    <p key={i} className="text-muted-foreground tabular-nums">
                      {formatExercise(exercise)}
                    </p>
                  ))}
                  {(workout.data.splits?.length ?? 0) > 1 && (
                    <Collapsible>
                      <CollapsibleTrigger className="group flex min-h-7 items-center gap-1 rounded-md text-muted-foreground hover:text-foreground pointer-coarse:min-h-11">
                        Splits
                        <ChevronDown className="size-4 transition-transform group-data-[state=open]:rotate-180" />
                      </CollapsibleTrigger>
                      <CollapsibleContent className="pt-1">
                        <Splits splits={workout.data.splits!} />
                      </CollapsibleContent>
                    </Collapsible>
                  )}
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
