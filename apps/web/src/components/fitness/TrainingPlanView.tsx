import { useState } from 'react'
import { ClipboardList, Calendar, ChevronDown, ChevronRight, StickyNote } from 'lucide-react'
import clsx from 'clsx'
import type { TrainingPlan } from '@/types'

interface TrainingPlanViewProps {
  plan: TrainingPlan
  compact?: boolean
  className?: string
}

// Type-guard helpers for detecting plan structure
function hasWeeklySchedule(data: Record<string, unknown>): data is Record<string, unknown> & { schedule: { week: number; focus: string; sessions: { day: string; type: string; description: string; duration_min?: number; intensity?: string }[] }[] } {
  return Array.isArray(data.schedule) && data.schedule.length > 0 && typeof data.schedule[0]?.week === 'number'
}

function hasExerciseList(data: Record<string, unknown>): data is Record<string, unknown> & { exercises: { name: string; sets?: number; reps?: string }[] } {
  return Array.isArray(data.exercises) && data.exercises.length > 0 && typeof data.exercises[0]?.name === 'string'
}

function hasPhasedStructure(data: Record<string, unknown>): data is Record<string, unknown> & { phases: { name: string; weeks: number; description: string }[] } {
  return Array.isArray(data.phases) && data.phases.length > 0 && typeof data.phases[0]?.name === 'string'
}

function hasNotes(data: Record<string, unknown>): boolean {
  return typeof data.notes === 'string' && data.notes.length > 0
}

export function TrainingPlanView({ plan, compact = false, className }: TrainingPlanViewProps) {
  const [expandedWeek, setExpandedWeek] = useState<number | null>(null)
  const data = plan.data as Record<string, unknown>

  // Calculate current week from creation date
  const createdDate = new Date(plan.createdAt)
  const weeksSinceCreation = Math.floor((Date.now() - createdDate.getTime()) / (7 * 24 * 60 * 60 * 1000))
  const totalWeeks = typeof data.weeks === 'number' ? data.weeks : null
  const currentWeek = totalWeeks ? Math.min(weeksSinceCreation + 1, totalWeeks) : null

  const isActive = data.active !== false

  return (
    <div className={clsx('space-y-3', className)}>
      {/* Header — always shown */}
      <div className="flex items-start gap-2">
        <ClipboardList className="h-3.5 w-3.5 text-daemon-400 mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <p className="text-xs text-zinc-200 font-medium truncate">
              {(data.name as string) ?? 'Training Plan'}
            </p>
            {isActive && (
              <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-emerald-900/40 text-emerald-400 shrink-0">
                active
              </span>
            )}
          </div>
          <p className="text-[10px] text-zinc-500 mt-0.5">{data.goal as string}</p>
          <div className="flex items-center gap-2 mt-1">
            {totalWeeks != null && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-400">
                {totalWeeks} weeks
              </span>
            )}
            {typeof data.sessions_per_week === 'number' && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-400">
                {data.sessions_per_week}x/week
              </span>
            )}
            {typeof data.frequency === 'string' && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-400">
                {data.frequency}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Progress bar — when weeks + createdAt known */}
      {currentWeek != null && totalWeeks != null && (
        <div className="ml-5.5">
          <div className="flex items-center justify-between text-[10px] text-zinc-500 mb-1">
            <span>Week {currentWeek} of {totalWeeks}</span>
            <span>{Math.round((currentWeek / totalWeeks) * 100)}%</span>
          </div>
          <div className="h-1.5 rounded-full bg-zinc-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-daemon-500 to-daemon-400 transition-all"
              style={{ width: `${(currentWeek / totalWeeks) * 100}%` }}
            />
          </div>
        </div>
      )}

      {/* This week's sessions — when weekly schedule exists */}
      {hasWeeklySchedule(data) && currentWeek != null && (() => {
        const thisWeek = data.schedule.find((w) => w.week === currentWeek)
        if (!thisWeek) return null
        return (
          <div className="ml-5.5">
            <p className="text-[10px] text-zinc-500 mb-1.5">
              This week: <span className="text-zinc-400">{thisWeek.focus}</span>
            </p>
            <div className="space-y-1">
              {thisWeek.sessions.map((s, i) => (
                <div key={i} className="flex items-center gap-1.5 text-[11px]">
                  <Calendar className="h-2.5 w-2.5 text-zinc-600 shrink-0" />
                  <span className="text-zinc-500 w-12 shrink-0">{s.day?.slice(0, 3)}</span>
                  <span className="text-zinc-300 capitalize truncate">{s.type}</span>
                  {s.duration_min && (
                    <span className="text-zinc-600 shrink-0">{s.duration_min}m</span>
                  )}
                  {s.intensity && s.intensity !== 'rest' && (
                    <span className={clsx(
                      'text-[9px] px-1 py-0.5 rounded shrink-0',
                      s.intensity === 'easy' && 'bg-emerald-900/40 text-emerald-400',
                      s.intensity === 'moderate' && 'bg-amber-900/40 text-amber-400',
                      s.intensity === 'hard' && 'bg-red-900/40 text-red-400',
                    )}>
                      {s.intensity}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )
      })()}

      {/* Full schedule accordion — non-compact mode */}
      {!compact && hasWeeklySchedule(data) && (
        <div className="ml-5.5 space-y-1">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mt-2 mb-1">
            Full Schedule
          </p>
          {data.schedule.map((week) => (
            <div key={week.week} className="border border-zinc-800/60 rounded-lg overflow-hidden">
              <button
                onClick={() => setExpandedWeek(expandedWeek === week.week ? null : week.week)}
                className={clsx(
                  'w-full flex items-center gap-2 px-2.5 py-1.5 text-[11px] hover:bg-zinc-800/40 transition-colors',
                  week.week === currentWeek && 'bg-daemon-900/20',
                )}
              >
                {expandedWeek === week.week ? (
                  <ChevronDown className="h-3 w-3 text-zinc-500 shrink-0" />
                ) : (
                  <ChevronRight className="h-3 w-3 text-zinc-500 shrink-0" />
                )}
                <span className="text-zinc-400 font-medium">Week {week.week}</span>
                <span className="text-zinc-600">{week.focus}</span>
                {week.week === currentWeek && (
                  <span className="text-[9px] px-1 py-0.5 rounded bg-daemon-900/40 text-daemon-400 ml-auto shrink-0">
                    current
                  </span>
                )}
              </button>
              {expandedWeek === week.week && (
                <div className="px-2.5 pb-2 space-y-1">
                  {week.sessions.map((s, i) => (
                    <div key={i} className="flex items-center gap-1.5 text-[11px]">
                      <Calendar className="h-2.5 w-2.5 text-zinc-600 shrink-0" />
                      <span className="text-zinc-500 w-12 shrink-0">{s.day?.slice(0, 3)}</span>
                      <span className="text-zinc-300 capitalize truncate">{s.type}</span>
                      {s.duration_min && (
                        <span className="text-zinc-600 shrink-0">{s.duration_min}m</span>
                      )}
                      {s.intensity && s.intensity !== 'rest' && (
                        <span className={clsx(
                          'text-[9px] px-1 py-0.5 rounded shrink-0',
                          s.intensity === 'easy' && 'bg-emerald-900/40 text-emerald-400',
                          s.intensity === 'moderate' && 'bg-amber-900/40 text-amber-400',
                          s.intensity === 'hard' && 'bg-red-900/40 text-red-400',
                        )}>
                          {s.intensity}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Phased structure — when plan has phases */}
      {hasPhasedStructure(data) && (
        <div className="ml-5.5 space-y-1.5">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">Phases</p>
          {data.phases.map((phase, i) => (
            <div key={i} className="flex items-start gap-2 text-[11px]">
              <div className="h-4 w-4 rounded bg-zinc-800 flex items-center justify-center shrink-0 text-[9px] text-zinc-400 font-medium">
                {i + 1}
              </div>
              <div>
                <p className="text-zinc-300 font-medium">{phase.name}</p>
                <p className="text-zinc-600">{phase.weeks} weeks — {phase.description}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Exercise list — when plan has exercise list */}
      {!compact && hasExerciseList(data) && (
        <div className="ml-5.5 space-y-1">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">Exercises</p>
          {data.exercises.map((ex, i) => (
            <div key={i} className="flex items-center gap-2 text-[11px]">
              <span className="text-zinc-300">{ex.name}</span>
              {ex.sets != null && ex.reps && (
                <span className="text-zinc-600">{ex.sets}x{ex.reps}</span>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Notes — when present */}
      {hasNotes(data) && (
        <div className="ml-5.5 flex items-start gap-1.5">
          <StickyNote className="h-3 w-3 text-zinc-600 mt-0.5 shrink-0" />
          <p className="text-[10px] text-zinc-500 italic">{data.notes as string}</p>
        </div>
      )}

      {/* Fallback — unknown structure */}
      {!hasWeeklySchedule(data) && !hasExerciseList(data) && !hasPhasedStructure(data) && (
        <div className="ml-5.5">
          <pre className="text-[10px] text-zinc-600 bg-zinc-900/50 rounded-lg p-2 overflow-x-auto max-h-40">
            {JSON.stringify(data, null, 2)}
          </pre>
        </div>
      )}
    </div>
  )
}
