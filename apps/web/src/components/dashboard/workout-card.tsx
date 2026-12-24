import { Clock, Gauge } from 'lucide-react'
import { TypeIcon } from '@/components/session-parts'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { capitalize, formatMinutes } from '@/lib/format'

interface WorkoutCardProps {
  type?: string
  title?: string
  description?: string
  exercises?: { name: string; sets?: number; reps?: number | string; duration?: string; rest?: string }[]
  estimated_duration?: number
  difficulty?: string
}

/** A workout that the agent suggests. */
export function WorkoutCard({ type = 'workout', title, description, exercises, estimated_duration, difficulty }: WorkoutCardProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-3">
          <TypeIcon type={type} />
          <h2>{title ?? capitalize(type)}</h2>
        </CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent>
        <div className="flex flex-wrap gap-2">
          <Badge variant="secondary">{capitalize(type)}</Badge>
          {estimated_duration !== undefined && (
            <Badge variant="outline">
              <Clock /> {formatMinutes(estimated_duration)}
            </Badge>
          )}
          {difficulty && (
            <Badge variant="outline">
              <Gauge /> {capitalize(difficulty)}
            </Badge>
          )}
        </div>
        {Array.isArray(exercises) && exercises.length > 0 && (
          <ol className="divide-y border-t">
            {exercises.map((exercise, i) => (
              <li key={i} className="flex justify-between gap-4 py-2">
                <span>{exercise.name}</span>
                <span className="text-right text-muted-foreground tabular-nums">
                  {[
                    exercise.sets && exercise.reps ? `${exercise.sets} × ${exercise.reps}` : '',
                    exercise.duration ?? '',
                    exercise.rest ? `rest ${exercise.rest}` : '',
                  ]
                    .filter(Boolean)
                    .join(', ')}
                </span>
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  )
}
