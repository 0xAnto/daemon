import { getSql, type Sql } from '@daemon/db'
import { dateIn, dayIndex } from './domain/dates'
import { locateSession, type PlanRow } from './domain/plan'
import { planView, type PlanMove, type PlanView } from './domain/plan-view'
import type { Workout } from './domain/workout'

/** All workouts, newest first. `range` gives only those that were created in it. */
export async function loadWorkouts(
  userId: string,
  timezone: string,
  range?: { from: Date; to: Date },
  sql: Sql = getSql(),
): Promise<Workout[]> {
  // ponytail: one person's history fits in memory. Filter in SQL if it grows past this cap.
  const rows = await sql`
    SELECT id, data, created_at
    FROM skill_data
    WHERE user_id = ${userId} AND skill_id = 'fitness' AND entity_type = 'workout'
      ${range ? sql`AND created_at BETWEEN ${range.from} AND ${range.to}` : sql``}
    ORDER BY created_at DESC
    LIMIT 2000
  `
  return rows
    .map((row) => {
      const data = row.data as Record<string, any>
      return {
        ...data,
        id: row.id as string,
        type: String(data.type ?? 'other'),
        date: (data.date as string | undefined) ?? dateIn(timezone, row.created_at as Date),
      }
    })
    .sort((a, b) => b.date.localeCompare(a.date))
}

/** All training plans, newest first. */
export async function loadPlans(userId: string): Promise<PlanRow[]> {
  const rows = await getSql()`
    SELECT id, data, created_at
    FROM skill_data
    WHERE user_id = ${userId} AND skill_id = 'fitness' AND entity_type = 'training_plan'
    ORDER BY created_at DESC
  `
  return rows.map((r) => ({ id: r.id as string, data: r.data as Record<string, any>, createdAt: r.created_at as Date }))
}

export function activePlan(plans: PlanRow[]): PlanRow | undefined {
  return plans.find((p) => p.data.active === true)
}

export async function loadPlanView(
  userId: string,
  timezone: string,
  options?: { readOnly?: boolean },
): Promise<PlanView | null> {
  const [plans, workouts] = await Promise.all([loadPlans(userId), loadWorkouts(userId, timezone)])
  const plan = activePlan(plans)
  return plan ? planView(plan, workouts, dateIn(timezone), timezone, options) : null
}

/** The active plan. No other request can change it before the transaction ends. */
export async function lockActivePlan(sql: Sql, userId: string): Promise<PlanRow | undefined> {
  const [row] = await sql`
    SELECT id, data, created_at FROM skill_data
    WHERE user_id = ${userId} AND skill_id = 'fitness' AND entity_type = 'training_plan'
      AND (data->>'active')::boolean = true
    ORDER BY created_at DESC LIMIT 1
    FOR UPDATE
  `
  return row && { id: row.id, data: row.data, createdAt: row.created_at }
}

export type MoveResult = { plan: PlanView; move: PlanMove } | { conflict: boolean; error: string }

/** Changes the day of one session of the active plan. `planId` and `fromDay` are the state that the caller saw. */
export async function moveSession(
  userId: string,
  timezone: string,
  { planId, sessionId, fromDay, toDay }: { planId?: string; sessionId: string; fromDay?: string; toDay: string },
): Promise<MoveResult> {
  const workouts = await loadWorkouts(userId, timezone)
  const result = await getSql().begin(async (tx): Promise<MoveResult> => {
    const sql = tx as unknown as Sql // the postgres types drop the call signature
    const row = await lockActivePlan(sql, userId)
    if (!row || (planId && row.id !== planId)) return { conflict: true, error: 'This plan is not active any more.' }
    const at = locateSession(row.data, sessionId)
    if (!at) return { conflict: true, error: 'This session is not in the active plan.' }
    if (fromDay && dayIndex(String(at.session.day)) !== dayIndex(fromDay)) {
      return { conflict: true, error: `This session is not on ${fromDay} any more.` }
    }

    const today = dateIn(timezone)
    const move = planView(row, workouts, today, timezone).moves[sessionId]?.find((m) => m.day === toDay)
    if (!move) return { conflict: false, error: `This session cannot move to ${toDay}.` }

    const path = ['schedule', String(at.week), 'sessions', String(at.index), 'day']
    const [updated] = await sql`
      UPDATE skill_data SET data = jsonb_set(data, ${path}::text[], to_jsonb(${toDay}::text)), updated_at = now()
      WHERE id = ${row.id}
      RETURNING data
    `
    return { plan: planView({ ...row, data: updated.data }, workouts, today, timezone), move }
  })
  return result as MoveResult
}

/** False if the user has no such workout. */
export async function deleteWorkout(userId: string, id: string): Promise<boolean> {
  const rows = await getSql()`
    DELETE FROM skill_data
    WHERE id = ${id} AND user_id = ${userId} AND skill_id = 'fitness' AND entity_type = 'workout'
    RETURNING id
  `
  return rows.length > 0
}

/** Records that a workout is the result of one session. */
export async function linkWorkout(userId: string, workoutId: string, planSession: string): Promise<void> {
  await getSql()`
    UPDATE skill_data SET data = data || jsonb_build_object('plan_session', ${planSession}::text)
    WHERE id = ${workoutId} AND user_id = ${userId}
  `
}
