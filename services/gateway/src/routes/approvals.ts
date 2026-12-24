import { Hono } from 'hono'
import { getSql } from '@daemon/db'
import { listPendingApprovals, resolveApproval } from '@daemon/agent-runtime'
import {
  buildPlan,
  dateIn,
  loadPlanView,
  loadWorkouts,
  planInputError,
  planView,
  safeTimezone,
} from '@daemon/skill-fitness'
import { memory, toolExecutor } from '../agent'
import type { AuthEnv } from '../middleware/auth'
import { isUuid, readJson } from '../request'

const approvals = new Hono<AuthEnv>()

approvals.get('/v1/approvals', async (c) => {
  const sessionId = c.req.query('sessionId')
  if (!isUuid(sessionId)) return c.json({ error: 'sessionId must be a UUID' }, 400)
  return c.json({ approvals: await listPendingApprovals(c.get('userId'), sessionId) })
})

/** The active plan and the plan that a pending save_training_plan call would save. */
approvals.get('/v1/approvals/:id/plan', async (c) => {
  const userId = c.get('userId')
  const id = c.req.param('id')
  const [row] = isUuid(id)
    ? await getSql()`
        SELECT args, timezone FROM approvals
        WHERE id = ${id} AND user_id = ${userId} AND tool_name = 'save_training_plan' AND status = 'pending'
      `
    : []
  if (!row || planInputError(row.args)) return c.json({ error: 'There is no plan for this approval' }, 404)

  const timezone = safeTimezone(c.req.query('timezone'))
  const [current, workouts] = await Promise.all([
    loadPlanView(userId, timezone, { readOnly: true }),
    loadWorkouts(userId, timezone),
  ])
  // The approval runs with its own time zone, and that sets the default start date.
  const { data } = buildPlan(row.args, dateIn(row.timezone))
  const proposed = planView({ id, data, createdAt: new Date() }, workouts, dateIn(timezone), timezone, { readOnly: true })
  return c.json({ current, proposed })
})

approvals.post('/v1/approvals/:id', async (c) => {
  const userId = c.get('userId')
  const id = c.req.param('id')
  const decision = (await readJson(c))?.decision
  if (decision !== 'approve' && decision !== 'reject') {
    return c.json({ error: 'decision must be "approve" or "reject"' }, 400)
  }
  if (!isUuid(id)) return c.json({ error: 'Approval not found' }, 404)

  const resolved = await resolveApproval(toolExecutor, userId, id, decision)
  if (!resolved) {
    const [row] = await getSql()`SELECT id FROM approvals WHERE id = ${id} AND user_id = ${userId}`
    return row
      ? c.json({ error: 'This approval is already resolved' }, 409)
      : c.json({ error: 'Approval not found' }, 404)
  }

  // The next turn reads the outcome from the conversation.
  await memory.conversation.append(userId, resolved.approval.sessionId, 'assistant', resolved.message)
  return c.json(resolved)
})

export { approvals }
