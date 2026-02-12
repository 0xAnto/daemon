import { useState, useEffect, useRef } from 'react'
import { Target, TrendingUp, Flame, Activity, ChevronRight } from 'lucide-react'
import clsx from 'clsx'
import { api } from '@/lib/api'
import { TrainingPlanView } from '@/components/fitness/TrainingPlanView'
import type { ProfileFact, WorkoutRecord, TrainingPlan } from '@/types'

interface ContextPanelInitialData {
  workoutStats: Record<string, unknown>
  recentWorkouts: WorkoutRecord[]
  trainingPlans: TrainingPlan[]
  profile: ProfileFact[]
}

interface ContextPanelProps {
  className?: string
  refreshKey?: number
  initialData?: ContextPanelInitialData
}

export function ContextPanel({ className, refreshKey, initialData }: ContextPanelProps) {
  const [stats, setStats] = useState<Record<string, unknown>>(initialData?.workoutStats ?? {})
  const [goals, setGoals] = useState<ProfileFact[]>(() => {
    if (!initialData?.profile) return []
    return initialData.profile.filter((f) => f.category === 'goals' && f.value.trim() !== '')
  })
  const [recentWorkouts, setRecentWorkouts] = useState<WorkoutRecord[]>(() => {
    if (!initialData?.recentWorkouts) return []
    return initialData.recentWorkouts.slice(0, 5).reverse()
  })
  const [plans, setPlans] = useState<TrainingPlan[]>(() => {
    if (!initialData?.trainingPlans) return []
    return sortPlans(initialData.trainingPlans)
  })
  const [expandedPlanId, setExpandedPlanId] = useState<string | null>(() => {
    if (!initialData?.trainingPlans) return null
    const sorted = sortPlans(initialData.trainingPlans)
    return sorted.find((p) => p.data?.active)?.id ?? null
  })
  const hasInitialData = useRef(!!initialData)

  // Populate from initial data when it arrives async
  useEffect(() => {
    if (initialData && !hasInitialData.current) {
      setStats(initialData.workoutStats)
      setGoals(initialData.profile.filter((f) => f.category === 'goals' && f.value.trim() !== ''))
      setRecentWorkouts(initialData.recentWorkouts.slice(0, 5).reverse())
      const sorted = sortPlans(initialData.trainingPlans)
      setPlans(sorted)
      const firstActive = sorted.find((p) => p.data?.active)
      if (firstActive) setExpandedPlanId(firstActive.id)
      hasInitialData.current = true
    }
  }, [initialData])

  // Refetch on refreshKey change, skip initial mount if we have initial data
  useEffect(() => {
    if (refreshKey === 0 && hasInitialData.current) return
    api.getWorkoutStats().then(setStats).catch(() => {})
    api.getProfile().then((facts) => {
      setGoals(facts.filter((f) => f.category === 'goals' && f.value.trim() !== ''))
    }).catch(() => {})
    api.getWorkouts().then((w) => {
      setRecentWorkouts(w.slice(-5).reverse())
    }).catch(() => {})
    api.getTrainingPlans().then((fetched) => {
      const sorted = sortPlans(fetched)
      setPlans(sorted)
      const firstActive = sorted.find((p) => p.data?.active)
      if (firstActive) setExpandedPlanId(firstActive.id)
    }).catch(() => {})
  }, [refreshKey])

  const weekCount = stats.weeklyCount ?? 0
  const totalDistance = stats.totalDistance ?? 0
  const totalWorkouts = stats.totalWorkouts ?? 0

  return (
    <div className={clsx('flex flex-col h-full overflow-y-auto', className)}>
      {/* Quick stats */}
      <div className="px-4 py-4 border-b border-zinc-800/60">
        <h4 className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-3">
          Quick Stats
        </h4>
        <div className="grid grid-cols-1 gap-2">
          <StatRow icon={Activity} label="This week" value={`${weekCount} workouts`} />
          <StatRow icon={TrendingUp} label="Total distance" value={`${totalDistance} km`} />
          <StatRow icon={Flame} label="Total" value={`${totalWorkouts} workouts`} />
        </div>
      </div>

      {/* Training Plans */}
      <div className="px-4 py-4 border-b border-zinc-800/60">
        <h4 className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-3">
          Training Plans
        </h4>
        {plans.length > 0 ? (
          <div className="space-y-1">
            {plans.map((plan) => {
              const isExpanded = expandedPlanId === plan.id
              const isActive = plan.data?.active as boolean | undefined
              return (
                <div key={plan.id}>
                  <button
                    onClick={() => setExpandedPlanId(isExpanded ? null : plan.id)}
                    className="w-full flex items-center gap-1.5 py-1.5 px-1 rounded hover:bg-zinc-800/50 transition-colors text-left"
                  >
                    <ChevronRight className={clsx(
                      'h-3 w-3 text-zinc-500 transition-transform shrink-0',
                      isExpanded && 'rotate-90'
                    )} />
                    <span className="text-xs text-zinc-300 truncate flex-1">
                      {plan.data?.name ?? 'Untitled Plan'}
                    </span>
                    {isActive && (
                      <span className="text-[9px] font-medium text-daemon-400 bg-daemon-400/10 px-1.5 py-0.5 rounded shrink-0">
                        Active
                      </span>
                    )}
                  </button>
                  {isExpanded && (
                    <div className="mt-1 mb-2">
                      <TrainingPlanView plan={plan} compact />
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        ) : null}
      </div>

      {/* Goals */}
      <div className="px-4 py-4 border-b border-zinc-800/60">
        <h4 className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-3">
          Goals
        </h4>
        {goals.length > 0 ? (
          <div className="space-y-2">
            {goals.map((g) => (
              <div key={g.id} className="flex items-start gap-2">
                <Target className="h-3.5 w-3.5 text-daemon-400 mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs text-zinc-300 font-medium">{g.key.replace(/_/g, ' ')}</p>
                  <p className="text-xs text-zinc-500">{g.value}</p>
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </div>

      {/* Recent activity */}
      <div className="px-4 py-4">
        <h4 className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-3">
          Recent Activity
        </h4>
        {recentWorkouts.length > 0 ? (
          <div className="space-y-2">
            {recentWorkouts.map((w) => (
              <div key={w.id} className="flex items-center gap-2 text-xs">
                <div className="h-6 w-6 rounded bg-zinc-800 flex items-center justify-center shrink-0">
                  <Activity className="h-3 w-3 text-zinc-400" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-zinc-300 capitalize truncate">{w.data?.type ?? 'workout'}</p>
                  <p className="text-zinc-600">
                    {w.data?.duration_min ?? 0}min
                    {w.data?.distance_km ? ` / ${w.data.distance_km}km` : ''}
                  </p>
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  )
}

function sortPlans(plans: TrainingPlan[]): TrainingPlan[] {
  return [...plans].sort((a, b) => {
    const aActive = a.data?.active ? 1 : 0
    const bActive = b.data?.active ? 1 : 0
    if (aActive !== bActive) return bActive - aActive
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  })
}

function StatRow({ icon: Icon, label, value }: { icon: typeof Activity; label: string; value: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="h-7 w-7 rounded-lg bg-zinc-800/80 flex items-center justify-center shrink-0">
        <Icon className="h-3.5 w-3.5 text-zinc-400" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[10px] text-zinc-500">{label}</p>
        <p className="text-xs text-zinc-200 font-medium">{value}</p>
      </div>
    </div>
  )
}
