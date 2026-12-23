import type { ComponentType } from 'react'
import { MetricCard } from '@/components/dashboard/metric-card'
import { TodaySession, TrainingPlanView } from '@/components/dashboard/plan-cards'
import { ProgressChart } from '@/components/dashboard/progress-chart'
import { SeriesChart, type SeriesChartProps } from '@/components/dashboard/series-chart'
import { StrengthProgress } from '@/components/dashboard/strength-progress'
import { WorkoutCard } from '@/components/dashboard/workout-card'
import { WorkoutLog } from '@/components/dashboard/workout-log'

/** Component names that a dashboard schema can use. */
export const registry: Record<string, ComponentType<any>> = {
  metric_card: MetricCard,
  line_chart: (props: SeriesChartProps) => <SeriesChart {...props} kind="line" />,
  bar_chart: (props: SeriesChartProps) => <SeriesChart {...props} kind="bar" />,
  progress_chart: ProgressChart,
  workout_log: WorkoutLog,
  workout_card: WorkoutCard,
  training_plan_view: TrainingPlanView,
  today_session: TodaySession,
  strength_progress: StrengthProgress,
}
