import { type ComponentType } from 'react'

// ---------------------------------------------------------------------------
// Component Registry
// Maps component name strings (from UI schemas) to React components.
// The agent composes the workspace by emitting a UISchema that references
// these names. Scoped to fitness for now — add a skill's components here.
// ---------------------------------------------------------------------------

const registry = new Map<string, ComponentType<any>>()

export function registerComponent(name: string, component: ComponentType<any>): void {
  registry.set(name, component)
}

export function getComponent(name: string): ComponentType<any> | undefined {
  return registry.get(name)
}

export function hasComponent(name: string): boolean {
  return registry.has(name)
}

export function getRegisteredNames(): string[] {
  return Array.from(registry.keys())
}

// Shared chart/metric primitives
import { MetricCard } from '../dashboard/MetricCard'
import { LineChart } from '../dashboard/LineChart'

// Fitness components
import { WorkoutLog } from '../fitness/WorkoutLog'
import { ProgressChart } from '../fitness/ProgressChart'
import { WorkoutCard } from '../fitness/WorkoutCard'
import { TrainingPlanView } from '../fitness/TrainingPlanView'

registerComponent('metric_card', MetricCard)
registerComponent('line_chart', LineChart)

registerComponent('workout_log', WorkoutLog)
registerComponent('progress_chart', ProgressChart)
registerComponent('workout_card', WorkoutCard)
registerComponent('training_plan_view', TrainingPlanView)
