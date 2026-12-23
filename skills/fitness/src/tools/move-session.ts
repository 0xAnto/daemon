import type { ToolContext, ToolDefinition } from '@daemon/shared'
import { loadPlanView, moveSession } from '../data'
import { DAYS } from '../domain/dates'

/** The sessions in the week of this id, or in the current week, so that the model can correct a wrong id. */
async function sessionList(sessionId: string, ctx: ToolContext): Promise<string> {
  const plan = await loadPlanView(ctx.userId, ctx.timezone)
  const inWeek = (n: number) => plan?.schedule.find((w) => w.week === n)
  const week = inWeek(parseInt(sessionId)) ?? inWeek(Math.max(plan?.currentWeek ?? 1, 1))
  if (!week) return ''
  return ` Sessions of week ${week.week}: ${week.sessions.map((s) => `${s.id} ${s.day} ${s.type}`).join(', ')}.`
}

export const moveSessionTool: ToolDefinition = {
  name: 'move_session',
  description:
    'Move one session of the active training plan to another day of the same week, today or later. get_plan with focus "this_week" gives the session ids; for a different week, also give its week number. The move is done at once, without approval. The result lists warnings, for example two hard days in a row.',
  parameters: {
    type: 'object',
    properties: {
      session_id: { type: 'string', description: 'The id of the session, for example "3-1"' },
      from_day: { type: 'string', enum: DAYS, description: 'The day that the session is on now' },
      to_day: { type: 'string', enum: DAYS },
    },
    required: ['session_id', 'from_day', 'to_day'],
  },
  skillId: 'fitness',
  execute: async (params: unknown, ctx) => {
    const { session_id, from_day, to_day } = params as { session_id: string; from_day: string; to_day: string }
    const result = await moveSession(ctx.userId, ctx.timezone, { sessionId: session_id, fromDay: from_day, toDay: to_day })
    if ('error' in result) {
      return { success: false, message: result.conflict ? `${result.error}${await sessionList(session_id, ctx)}` : result.error }
    }
    const session = result.plan.schedule.flatMap((w) => w.sessions).find((s) => s.id === session_id)
    return {
      success: true,
      message: `Moved the session "${session?.description}" from ${from_day} to ${to_day} ${result.move.date}.`,
      warnings: result.move.warnings,
    }
  },
}
