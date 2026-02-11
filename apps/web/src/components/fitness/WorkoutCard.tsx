import clsx from 'clsx'
import { Card } from '../ui/Card'
import { Badge } from '../ui/Badge'
import {
  Dumbbell,
  Bike,
  Footprints,
  Waves,
  Activity,
  Clock,
  Zap,
  type LucideIcon,
} from 'lucide-react'

interface Exercise {
  name: string
  sets?: number
  reps?: number
  duration?: string
  rest?: string
}

interface WorkoutCardProps {
  type: string
  title: string
  description?: string
  exercises?: Exercise[]
  estimated_duration?: number
  difficulty?: 'easy' | 'moderate' | 'hard'
  className?: string
}

const typeIconMap: Record<string, LucideIcon> = {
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
}

const typeColorMap: Record<string, string> = {
  running: 'text-emerald-400',
  run: 'text-emerald-400',
  cycling: 'text-blue-400',
  cycle: 'text-blue-400',
  bike: 'text-blue-400',
  swimming: 'text-cyan-400',
  swim: 'text-cyan-400',
  strength: 'text-purple-400',
  weights: 'text-purple-400',
  lifting: 'text-purple-400',
}

const difficultyVariant = {
  easy: 'success',
  moderate: 'warning',
  hard: 'danger',
} as const

export function WorkoutCard({
  type,
  title,
  description,
  exercises,
  estimated_duration,
  difficulty,
  className,
}: WorkoutCardProps) {
  const typeLower = type.toLowerCase()
  const IconComponent = typeIconMap[typeLower] || Activity
  const iconColor = typeColorMap[typeLower] || 'text-daemon-400'

  return (
    <Card hover glow className={clsx('flex flex-col', className)}>
      {/* Header */}
      <div className="flex items-start gap-3 mb-3">
        <div className={clsx('shrink-0 mt-0.5', iconColor)}>
          <IconComponent size={22} />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="text-base font-semibold text-zinc-100">{title}</h3>
          {description && (
            <p className="text-sm text-zinc-500 mt-0.5">{description}</p>
          )}
        </div>
      </div>

      {/* Meta badges */}
      <div className="flex items-center gap-2 mb-4">
        {estimated_duration != null && (
          <Badge variant="default" size="sm">
            <Clock size={11} className="mr-1" />
            {estimated_duration}m
          </Badge>
        )}
        {difficulty && (
          <Badge variant={difficultyVariant[difficulty]} size="sm">
            <Zap size={11} className="mr-1" />
            {difficulty}
          </Badge>
        )}
        <Badge variant="info" size="sm">
          {type}
        </Badge>
      </div>

      {/* Exercises */}
      {exercises && exercises.length > 0 && (
        <div className="flex flex-col gap-2 border-t border-zinc-800 pt-3">
          {exercises.map((exercise, i) => (
            <div
              key={i}
              className="flex items-center justify-between py-1.5 px-2 rounded-md hover:bg-zinc-800/40 transition-colors duration-100"
            >
              <div className="flex items-center gap-2">
                <span className="text-xs text-zinc-600 tabular-nums w-5 text-right">
                  {i + 1}.
                </span>
                <span className="text-sm text-zinc-300">{exercise.name}</span>
              </div>
              <div className="flex items-center gap-3 text-xs text-zinc-500">
                {exercise.sets != null && exercise.reps != null && (
                  <span className="tabular-nums">
                    {exercise.sets} x {exercise.reps}
                  </span>
                )}
                {exercise.duration && (
                  <span>{exercise.duration}</span>
                )}
                {exercise.rest && (
                  <span className="text-zinc-600">
                    rest {exercise.rest}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  )
}
