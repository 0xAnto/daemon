import { type ComponentType } from 'react'

// ---------------------------------------------------------------------------
// Component Registry
// Maps component name strings (from UI schemas) to React components.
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

// ---------------------------------------------------------------------------
// Register all built-in components
// ---------------------------------------------------------------------------

// Dashboard components
import { MetricCard } from '../dashboard/MetricCard'
import { LineChart } from '../dashboard/LineChart'
import { Checklist } from '../dashboard/Checklist'
import { GoalTracker } from '../dashboard/GoalTracker'
import { DataTable } from '../dashboard/DataTable'
import { StatGrid } from '../dashboard/StatGrid'
import { ActivityFeed } from '../dashboard/ActivityFeed'

// Fitness components
import { WorkoutLog } from '../fitness/WorkoutLog'
import { ProgressChart } from '../fitness/ProgressChart'
import { WorkoutCard } from '../fitness/WorkoutCard'
import { TrainingPlanView } from '../fitness/TrainingPlanView'

registerComponent('metric_card', MetricCard)
registerComponent('line_chart', LineChart)
registerComponent('checklist', Checklist)
registerComponent('goal_tracker', GoalTracker)
registerComponent('data_table', DataTable)
registerComponent('stat_grid', StatGrid)
registerComponent('activity_feed', ActivityFeed)

registerComponent('workout_log', WorkoutLog)
registerComponent('progress_chart', ProgressChart)
registerComponent('workout_card', WorkoutCard)
registerComponent('training_plan_view', TrainingPlanView)

// App components — Notes
import { NoteCard } from '../apps/notes/NoteCard'
import { NoteList } from '../apps/notes/NoteList'
import { NoteComposer } from '../apps/notes/NoteComposer'
import { MoodTracker } from '../apps/notes/MoodTracker'
import { JournalPrompt } from '../apps/notes/JournalPrompt'

// App components — Calendar
import { DayTimeline } from '../apps/calendar/DayTimeline'
import { WeekView } from '../apps/calendar/WeekView'
import { UpcomingEvents } from '../apps/calendar/UpcomingEvents'

// App components — Health
import { VitalsCard } from '../apps/health/VitalsCard'
import { SleepChart } from '../apps/health/SleepChart'
import { HabitGrid } from '../apps/health/HabitGrid'

// App components — Finance
import { BudgetOverview } from '../apps/finance/BudgetOverview'
import { TransactionList } from '../apps/finance/TransactionList'
import { SpendingChart } from '../apps/finance/SpendingChart'

registerComponent('note_card', NoteCard)
registerComponent('note_list', NoteList)
registerComponent('note_composer', NoteComposer)
registerComponent('mood_tracker', MoodTracker)
registerComponent('journal_prompt', JournalPrompt)

registerComponent('day_timeline', DayTimeline)
registerComponent('week_view', WeekView)
registerComponent('upcoming_events', UpcomingEvents)

registerComponent('vitals_card', VitalsCard)
registerComponent('sleep_chart', SleepChart)
registerComponent('habit_grid', HabitGrid)

registerComponent('budget_overview', BudgetOverview)
registerComponent('transaction_list', TransactionList)
registerComponent('spending_chart', SpendingChart)
