import { capitalize } from '@/lib/format'
import type { ChatMessage, ToolCall } from '@/types'

const labels: Record<string, { running: string; done: string; failed: string }> = {
  log_workout: { running: 'Logging workout', done: 'Logged workout', failed: 'Could not log workout' },
  get_progress: { running: 'Checking progress', done: 'Checked progress', failed: 'Could not check progress' },
  get_plan: { running: 'Reading training plan', done: 'Read training plan', failed: 'Could not read training plan' },
  save_training_plan: { running: 'Saving training plan', done: 'Saved training plan', failed: 'Could not save training plan' },
  move_session: { running: 'Moving session', done: 'Moved session', failed: 'Could not move session' },
  get_week_review: { running: 'Reviewing the week', done: 'Reviewed the week', failed: 'Could not review the week' },
  adjust_week: { running: 'Changing the week', done: 'Changed the week', failed: 'Could not change the week' },
  delete_training_plan: { running: 'Deleting training plan', done: 'Deleted training plan', failed: 'Could not delete training plan' },
  search_knowledge: { running: 'Searching knowledge base', done: 'Searched knowledge base', failed: 'Could not search knowledge base' },
  update_profile: { running: 'Updating profile', done: 'Updated profile', failed: 'Could not update profile' },
  remove_profile: { running: 'Removing profile fact', done: 'Removed profile fact', failed: 'Could not remove profile fact' },
  update_ui: { running: 'Updating progress page', done: 'Updated progress page', failed: 'Could not update progress page' },
}

export function resultStatus(result: unknown): ToolCall['status'] {
  const { error, success, status } = (result ?? {}) as { error?: unknown; success?: unknown; status?: unknown }
  if (status === 'waiting_for_approval') return 'waiting'
  return error || success === false ? 'failed' : 'done'
}

export function toolLabel(name: string, status: ToolCall['status']): string {
  if (status === 'waiting') return `Asked for approval: ${capitalize(name).toLowerCase()}`
  return labels[name]?.[status] ?? `${capitalize(name)}${status === 'failed' ? ' failed' : ''}`
}

/** These tools change what the plan shows. */
export const PLAN_TOOLS = ['log_workout', 'move_session', 'save_training_plan', 'delete_training_plan', 'adjust_week']

/** The approval card of these tools shows the new plan. */
export const PLAN_REQUESTS = ['save_training_plan', 'adjust_week']

const PLAN_QUESTION = /\b(plan|schedule|week|today|tomorrow|sessions?|workouts?)\b/i

function isAboutSchedule({ toolCalls, approvals }: ChatMessage, question: string): boolean {
  const requests = approvals.filter((a) => PLAN_REQUESTS.includes(a.toolName))
  // The approval card shows the new plan. The present plan next to it is confusing.
  if (requests.some((a) => a.status !== 'approved')) return false
  return (
    requests.length > 0 ||
    toolCalls.some(({ name, status, args }) => {
      if (status !== 'done') return false
      if (name === 'move_session' || PLAN_REQUESTS.includes(name)) return true
      if (name !== 'get_plan') return false
      // The model also reads the plan for questions that are not about it. After a reload there are no arguments.
      const focus = (args as { focus?: string } | undefined)?.focus
      return focus ? focus !== 'goals' : args === undefined && PLAN_QUESTION.test(question)
    })
  )
}

/** The id of the last reply that is about the schedule. Only that reply shows the live week. */
export function weekCardMessage(messages: ChatMessage[]): string | undefined {
  return messages.findLast((message, i) => {
    if (message.role !== 'assistant' || message.status === 'streaming') return false
    const question = messages.slice(0, i).findLast((m) => m.role === 'user')?.content ?? ''
    return isAboutSchedule(message, question)
  })?.id
}
