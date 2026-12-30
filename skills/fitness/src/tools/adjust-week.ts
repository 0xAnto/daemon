import type { ToolDefinition } from '@daemon/shared'
import { DAYS } from '../domain/dates'
import { SESSION_TYPES } from '../domain/plan'
import { amountLine, type AdjustInput, type PlanChange } from '../domain/plan-change'
import { adjustWeek, adjustmentChanges } from '../review-store'

const changeLine = ({ day, date, before, after }: PlanChange) => {
  const shortDate = new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' })
  return `${day} ${shortDate}: ${amountLine(before)} → ${amountLine(after)}`
}

/** The approval compares this text, so it must have each value that the call changes. */
const approvalLine = (c: PlanChange) =>
  `${changeLine(c)}${c.after.description === c.before.description ? '' : ` ("${c.after.description}")`}.`

export const adjustWeekTool: ToolDefinition = {
  name: 'adjust_week',
  description:
    'Change the distance, time, intensity, type, or text of some sessions in the present week or a later week of the active plan. To skip a session, give it the type "rest". It cannot change the day (use move_session), or a done or past session. The app asks the user for approval before the change. Give only the fields that change. If a new distance, time, type, or intensity does not agree with the present description, also give a new description.',
  parameters: {
    type: 'object',
    properties: {
      week: { type: 'integer', minimum: 1, description: 'The week number of the plan' },
      changes: {
        type: 'array',
        minItems: 1,
        items: {
          type: 'object',
          properties: {
            session_id: { type: 'string', description: 'The id from get_plan or get_week_review, for example "3-1"' },
            from_day: { type: 'string', enum: DAYS, description: 'The day that the session is on now' },
            distance_km: { type: 'number', minimum: 0.5, maximum: 100 },
            duration_min: { type: 'number', minimum: 5, maximum: 600 },
            intensity: { type: 'string', enum: ['easy', 'moderate', 'hard'] },
            type: { type: 'string', enum: SESSION_TYPES },
            description: { type: 'string', minLength: 3, maxLength: 300, description: 'The new text of the session' },
          },
          required: ['session_id', 'from_day'],
        },
      },
      reason: { type: 'string', minLength: 3, maxLength: 300, description: 'One short sentence for the user: why the week changes' },
    },
    required: ['week', 'changes', 'reason'],
  },
  skillId: 'fitness',
  requiresApproval: async (params: unknown, ctx) => {
    const input = params as AdjustInput
    const result = await adjustmentChanges(ctx.userId, ctx.timezone, input)
    return result && `Change week ${input.week} of "${result.planName}". ${result.changes.map(approvalLine).join(' ')}`
  },
  execute: async (params: unknown, ctx) => {
    const input = params as AdjustInput
    const result = await adjustWeek(ctx.userId, ctx.timezone, input)
    if ('error' in result) return { success: false, message: result.error }
    return { success: true, message: `Week ${input.week} changed: ${result.changes.map((c) => `${changeLine(c)}.`).join(' ')}` }
  },
}
