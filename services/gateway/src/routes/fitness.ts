import { Hono } from 'hono'
import { KeyedLock, toolError } from '@daemon/agent-runtime'
import {
  FEELS,
  decideReview,
  deleteWorkout,
  liftHistories,
  linkWorkout,
  loadPlanView,
  loadReview,
  loadWorkouts,
  moveSession,
  planSessionKey,
  safeTimezone,
  undoReview,
  type Feel,
} from '@daemon/skill-fitness'
import { toolExecutor } from '../agent'
import type { AuthEnv } from '../middleware/auth'
import { isUuid, readJson } from '../request'

const fitness = new Hono<AuthEnv>()
const completeLock = new KeyedLock()

const text = (value: unknown) => (typeof value === 'string' ? value : '')

fitness.get('/v1/fitness/plan', async (c) => {
  try {
    const plan = await loadPlanView(c.get('userId'), safeTimezone(c.req.query('timezone')))
    return c.json({ plan })
  } catch (err) {
    console.error('Plan status error:', err)
    return c.json({ error: 'Failed to fetch the training plan' }, 500)
  }
})

fitness.post('/v1/fitness/plan/move', async (c) => {
  const body = await readJson(c)
  const [planId, sessionId, fromDay, toDay] = [body?.planId, body?.sessionId, body?.fromDay, body?.toDay].map(text)
  if (!planId || !sessionId || !fromDay || !toDay) {
    return c.json({ error: 'planId, sessionId, fromDay and toDay are required' }, 400)
  }
  const result = await moveSession(c.get('userId'), safeTimezone(text(body?.timezone)), { planId, sessionId, fromDay, toDay })
  if ('error' in result) return c.json({ error: result.error }, result.conflict ? 409 : 400)
  return c.json({ plan: result.plan })
})

fitness.post('/v1/fitness/plan/complete', async (c) => {
  const userId = c.get('userId')
  const body = await readJson(c)
  const [planId, sessionId] = [body?.planId, body?.sessionId].map(text)
  if (!body || !planId || !sessionId) return c.json({ error: 'planId and sessionId are required' }, 400)
  const timezone = safeTimezone(text(body.timezone))

  // The second click of a double click must see the workout of the first one.
  const release = await completeLock.acquire(userId)
  try {
    const plan = await loadPlanView(userId, timezone)
    if (plan?.id !== planId) return c.json({ error: 'This plan is not active any more.' }, 409)
    const session = plan.schedule.flatMap((w) => w.sessions).find((s) => s.id === sessionId)
    if (!session) return c.json({ error: 'This session is not in the active plan.' }, 409)
    if (session.status === 'done') return c.json({ error: 'This session is already done.' }, 409)
    if (session.status === 'rest') return c.json({ error: 'A rest day has no workout.' }, 409)
    if (session.status === 'upcoming') return c.json({ error: 'This session is in the future. Move it to today first.' }, 409)

    const result = await toolExecutor.execute(
      'log_workout',
      sessionId,
      {
        type: session.type,
        ...(session.status === 'missed' && { date: session.date }),
        ...(body.durationMin != null && { duration_min: body.durationMin }),
        ...(body.distanceKm != null && { distance_km: body.distanceKm }),
        ...(body.notes != null && { notes: body.notes }),
        // An equal workout of this day belongs to a different session, because this one is not done.
        repeated: true,
      },
      { userId, timezone },
    )
    const error = toolError(result)
    if (error) return c.json({ error }, 400)
    const { workout_id: workoutId } = result.result as { workout_id: string }
    await linkWorkout(userId, workoutId, planSessionKey(planId, sessionId))
    return c.json({ plan: await loadPlanView(userId, timezone), workoutId })
  } finally {
    release()
  }
})

const isFeel = (value: unknown): value is Feel => FEELS.includes(value as Feel)
const weekNumber = (value: unknown) => (Number.isInteger(value) && Number(value) > 0 ? Number(value) : null)

fitness.get('/v1/fitness/review', async (c) => {
  const { week, feel } = c.req.query()
  if (week && !weekNumber(Number(week))) return c.json({ error: 'week must be a whole number from 1' }, 400)
  if (feel && !isFeel(feel)) return c.json({ error: `feel must be one of: ${FEELS.join(', ')}` }, 400)
  const review = await loadReview(c.get('userId'), safeTimezone(c.req.query('timezone')), {
    week: week ? Number(week) : undefined,
    feel: feel ? (feel as Feel) : undefined,
  })
  return c.json({ review })
})

fitness.post('/v1/fitness/review', async (c) => {
  const body = await readJson(c)
  const { feel, decision, sessionIds } = body ?? {}
  const [planId, version] = [body?.planId, body?.version].map(text)
  const week = weekNumber(body?.week)
  if (!planId || !version || !week) return c.json({ error: 'planId, week and version are required' }, 400)
  if (decision !== 'apply' && decision !== 'keep') return c.json({ error: 'decision must be "apply" or "keep"' }, 400)
  if (feel != null && !isFeel(feel)) return c.json({ error: `feel must be one of: ${FEELS.join(', ')}` }, 400)
  if (sessionIds != null && !(Array.isArray(sessionIds) && sessionIds.every((id) => typeof id === 'string'))) {
    return c.json({ error: 'sessionIds must be a list of session ids' }, 400)
  }
  const result = await decideReview(c.get('userId'), safeTimezone(text(body?.timezone)), {
    planId,
    week,
    version,
    feel: feel ?? undefined,
    decision,
    sessionIds: sessionIds ?? undefined,
  })
  return 'error' in result ? c.json(result, 409) : c.json(result)
})

fitness.post('/v1/fitness/review/undo', async (c) => {
  const body = await readJson(c)
  const planId = text(body?.planId)
  const week = weekNumber(body?.week)
  if (!planId || !week) return c.json({ error: 'planId and week are required' }, 400)
  const result = await undoReview(c.get('userId'), safeTimezone(text(body?.timezone)), { planId, week })
  return 'error' in result ? c.json(result, 409) : c.json(result)
})

fitness.delete('/v1/fitness/workouts/:id', async (c) => {
  const id = c.req.param('id')
  const deleted = isUuid(id) && (await deleteWorkout(c.get('userId'), id))
  return deleted ? c.json({ success: true }) : c.json({ error: 'Workout not found' }, 404)
})

fitness.get('/v1/fitness/strength', async (c) => {
  try {
    const workouts = await loadWorkouts(c.get('userId'), safeTimezone(c.req.query('timezone')))
    return c.json({ lifts: liftHistories(workouts) })
  } catch (err) {
    console.error('Strength history error:', err)
    return c.json({ error: 'Failed to fetch the strength history' }, 500)
  }
})

export { fitness }
