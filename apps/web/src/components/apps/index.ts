import { registerComponent } from '../registry/registry'

// Notes
import { NoteCard } from './notes/NoteCard'
import { NoteList } from './notes/NoteList'
import { MoodTracker } from './notes/MoodTracker'
import { JournalPrompt } from './notes/JournalPrompt'

// Calendar
import { DayTimeline } from './calendar/DayTimeline'
import { WeekView } from './calendar/WeekView'
import { UpcomingEvents } from './calendar/UpcomingEvents'

// Health
import { VitalsCard } from './health/VitalsCard'
import { SleepChart } from './health/SleepChart'
import { HabitGrid } from './health/HabitGrid'

// Finance
import { BudgetOverview } from './finance/BudgetOverview'
import { TransactionList } from './finance/TransactionList'
import { SpendingChart } from './finance/SpendingChart'

export function registerAppComponents() {
  registerComponent('note_card', NoteCard)
  registerComponent('note_list', NoteList)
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
}

// Re-export all components for direct use
export { NoteCard } from './notes/NoteCard'
export { NoteList } from './notes/NoteList'
export { MoodTracker } from './notes/MoodTracker'
export { JournalPrompt } from './notes/JournalPrompt'
export { DayTimeline } from './calendar/DayTimeline'
export { WeekView } from './calendar/WeekView'
export { UpcomingEvents } from './calendar/UpcomingEvents'
export { VitalsCard } from './health/VitalsCard'
export { SleepChart } from './health/SleepChart'
export { HabitGrid } from './health/HabitGrid'
export { BudgetOverview } from './finance/BudgetOverview'
export { TransactionList } from './finance/TransactionList'
export { SpendingChart } from './finance/SpendingChart'
