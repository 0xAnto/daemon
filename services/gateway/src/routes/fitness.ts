import { Hono } from 'hono'
import { KeyedLock, toolError } from '@daemon/agent-runtime'
import {
  deleteWorkout,
  liftHistories,
  linkWorkout,
  loadPlanView,
  loadWorkouts,
  moveSession,
  planSessionKey,
  safeTimezone,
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
