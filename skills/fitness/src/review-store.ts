import { getSql, type Sql } from '@daemon/db'
import { activePlan, loadPlans, loadWorkouts, lockActivePlan } from './data'
import { dateIn } from './domain/dates'
import type { PlanRow } from './domain/plan'
import { applyChanges, weekAdjustment, type AdjustInput, type PlanChange } from './domain/plan-change'
import { planView, type PlanView } from './domain/plan-view'
import { canRestore, currentReview, weekReview, type Feel, type StoredReview, type WeekReview } from './domain/review'
import type { Workout } from './domain/workout'

type Failure = { error: string }

const PLAN_CHANGED = 'This plan is not active any more.'

/** Without `week`: the review that is open now, or the last decided one. */
export async function loadReview(
  userId: string,
  timezone: string,
  { week, feel }: { week?: number; feel?: Feel },
): Promise<WeekReview | null> {
  const [plans, workouts] = await Promise.all([loadPlans(userId), loadWorkouts(userId, timezone)])
  const row = activePlan(plans)
  if (!row) return null
  const today = dateIn(timezone)
  return week ? weekReview(row, workouts, today, timezone, week, feel) : currentReview(row, workouts, today, timezone, feel)
}

/** Runs `change` on the locked active plan and stores the plan data that it returns. */
async function changePlan(
  userId: string,
  timezone: string,
  change: (row: PlanRow, workouts: Workout[], today: string) => { data: Record<string, any> } | Failure,
): Promise<{ row: PlanRow; workouts: Workout[]; today: string } | Failure> {
  const workouts = await loadWorkouts(userId, timezone)
  const today = dateIn(timezone)
  const result = await getSql().begin(async (tx) => {
    const sql = tx as unknown as Sql // the postgres types drop the call signature
    const row = await lockActivePlan(sql, userId)
    if (!row) return { error: PLAN_CHANGED }
    const changed = change(row, workouts, today)
    if ('error' in changed) return changed
    await sql`UPDATE skill_data SET data = ${sql.json(changed.data)}, updated_at = now() WHERE id = ${row.id}`
    return { row: { ...row, data: changed.data }, workouts, today }
  })
  return result as Awaited<ReturnType<typeof changePlan>>
}

async function changeReview(
  userId: string,
  timezone: string,
  planId: string,
  week: number,
  change: (row: PlanRow, workouts: Workout[], today: string) => { data: Record<string, any> } | Failure,
): Promise<{ review: WeekReview | null; plan: PlanView } | Failure> {
  const result = await changePlan(userId, timezone, (row, workouts, today) =>
    row.id === planId ? change(row, workouts, today) : { error: PLAN_CHANGED },
  )
  if ('error' in result) return result
  const { row, workouts, today } = result
  return {
    review: weekReview(row, workouts, today, timezone, week),
    plan: planView(row, workouts, today, timezone),
  }
}

/** Stores the decision about a review and applies its changes, or only those of `sessionIds`. */
export async function decideReview(
  userId: string,
  timezone: string,
  input: { planId: string; week: number; version: string; feel?: Feel; decision: 'apply' | 'keep'; sessionIds?: string[] },
) {
  const { planId, week, version, feel, decision, sessionIds } = input
  return changeReview(userId, timezone, planId, week, (row, workouts, today) => {
    const review = weekReview(row, workouts, today, timezone, week, feel)
    if (review?.status !== 'open') return { error: `The review of week ${week} is not open any more.` }
    const known = new Set(review.changes.map((c) => c.sessionId))
    if (review.version !== version || (decision === 'apply' && sessionIds?.some((id) => !known.has(id)))) {
      return { error: 'Your training data changed. Look at the new review first.' }
    }
    const changes = decision === 'apply' ? review.changes.filter((c) => !sessionIds || sessionIds.includes(c.sessionId)) : []
    const stored: StoredReview = {
      status: changes.length ? 'applied' : 'kept',
      feel,
      decided_at: new Date().toISOString(),
      changes,
    }
    const data = applyChanges(row.data, changes.map((c) => ({ sessionId: c.sessionId, values: c.after })))
    return { data: { ...data, reviews: { ...data.reviews, [week]: stored } } }
  })
}

/** Removes the decision. A session that changed again after the decision keeps its values. */
export async function undoReview(userId: string, timezone: string, { planId, week }: { planId: string; week: number }) {
  return changeReview(userId, timezone, planId, week, (row, workouts, today) => {
    const review = weekReview(row, workouts, today, timezone, week)
    if (!review?.canUndo) return { error: `There is nothing to undo for week ${week}.` }
    const sessions = new Map(
      planView(row, workouts, today, timezone, { readOnly: true })
        .schedule.flatMap((w) => w.sessions)
        .map((s) => [s.id, s]),
    )
    const restored = review.changes.filter((c) => canRestore(sessions.get(c.sessionId), c, today))
    const data = applyChanges(row.data, restored.map((c) => ({ sessionId: c.sessionId, values: c.before })))
    const { [week]: _, ...reviews } = data.reviews as Record<string, StoredReview>
    return { data: { ...data, reviews } }
  })
}

const adjusted = (data: Record<string, any>, changes: PlanChange[]) =>
  applyChanges(data, changes.map((c) => ({ sessionId: c.sessionId, values: c.after })))

/** The changes that adjust_week would make now, and the active plan without and with them. */
async function proposeAdjustment(userId: string, timezone: string, input: AdjustInput) {
  const [plans, workouts] = await Promise.all([loadPlans(userId), loadWorkouts(userId, timezone)])
  const row = activePlan(plans)
  if (!row) return { error: 'There is no active training plan.' }
  const result = weekAdjustment(planView(row, workouts, dateIn(timezone), timezone, { readOnly: true }), input)
  return 'error' in result ? result : { ...result, row }
}

/** The changes for the text of the approval, or null if the call is not valid. */
export async function adjustmentChanges(userId: string, timezone: string, input: AdjustInput) {
  const result = await proposeAdjustment(userId, timezone, input)
  return 'error' in result ? null : { planName: String(result.row.data.name), changes: result.changes }
}

/** The preview of an approval. The approval runs with its own time zone, so that one decides which sessions can change. */
export async function previewAdjustment(userId: string, timezone: string, input: AdjustInput, approvalTimezone: string) {
  const result = await proposeAdjustment(userId, approvalTimezone, input)
  if ('error' in result) return null
  const { row, changes } = result
  const workouts = await loadWorkouts(userId, timezone)
  const view = (data: Record<string, any>) => planView({ ...row, data }, workouts, dateIn(timezone), timezone, { readOnly: true })
  return { week: input.week, reason: input.reason, changes, current: view(row.data), proposed: view(adjusted(row.data, changes)) }
}

export async function adjustWeek(userId: string, timezone: string, input: AdjustInput): Promise<{ changes: PlanChange[] } | Failure> {
  let changes: PlanChange[] = []
  const result = await changePlan(userId, timezone, (row, workouts, today) => {
    const adjustment = weekAdjustment(planView(row, workouts, today, timezone, { readOnly: true }), input)
    if ('error' in adjustment) return adjustment
    changes = adjustment.changes
    return { data: adjusted(row.data, changes) }
  })
  return 'error' in result ? result : { changes }
}
