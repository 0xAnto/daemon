import { isDeepStrictEqual } from 'node:util'
import { getSql, type Sql } from '@daemon/db'
import { activePlan, loadPlans, loadWorkouts } from '../data'
import { addDays, dateIn } from '../domain/dates'
import { planStatus, type PlanSessionStatus } from '../domain/plan'
import { formatPace, type Workout } from '../domain/workout'
import { checkActivity, toActivity, type Activity } from './activity'
import { isImported, isSameActivity, isSimilar, workoutData, workoutLabel } from './match'
import { openFile, zipBudget } from './parse'
import { ImportError } from './raw'

export interface ImportActivity extends Activity {
  key: string
  fileName: string
  match: { status: 'new' | 'imported' | 'similar'; workoutId?: string; label?: string }
  /** The session of the active plan that this activity completes. */
  planSession?: { id: string; day: string; title: string }
}

export interface ImportPreview {
  activities: ImportActivity[]
  errors: { fileName: string; error: string }[]
}

/** The stored workouts that can match. A workout is created at most one day from its date. */
function nearWorkouts(userId: string, timezone: string, activities: Activity[], sql?: Sql): Promise<Workout[]> {
  const dates = activities.map((a) => a.date).sort()
  const range = {
    from: new Date(`${addDays(dates[0], -2)}T00:00:00Z`),
    to: new Date(`${addDays(dates.at(-1)!, 3)}T00:00:00Z`),
  }
  return loadWorkouts(userId, timezone, range, sql)
}

async function doneSessions(userId: string, timezone: string) {
  const plan = activePlan(await loadPlans(userId))
  return (workouts: Workout[]): PlanSessionStatus[] =>
    plan
      ? planStatus(plan, workouts, dateIn(timezone), timezone)
          .schedule.flatMap((w) => w.sessions)
          .filter((s) => s.status === 'done')
      : []
}

/** The name can come from a ZIP file. */
const showName = (name: string) => name.replace(/\p{Cc}/gu, '').slice(0, 200).toWellFormed()

const detail = (a: Activity) => Object.values(a).filter((value) => value !== undefined).length

export async function previewImport(userId: string, timezone: string, files: File[]): Promise<ImportPreview> {
  const found: (Activity & { key: string; fileName: string })[] = []
  const errors: ImportPreview['errors'] = []
  const fail = (name: string, err: unknown) => {
    if (!(err instanceof ImportError)) console.error('Import file error:', err)
    const entry = { fileName: showName(name), error: err instanceof ImportError ? err.message : 'This file cannot be read.' }
    if (!errors.some((e) => isDeepStrictEqual(e, entry))) errors.push(entry)
  }
  const budget = zipBudget()
  for (const file of files) {
    try {
      for (const { name, parse } of await openFile(file, budget)) {
        await Bun.sleep(0) // other requests can run between two files
        try {
          for (const raw of parse()) {
            try {
              found.push({ key: String(found.length), fileName: showName(name), ...toActivity(raw, timezone) })
            } catch (err) {
              fail(name, err)
            }
          }
        } catch (err) {
          fail(name, err)
        }
      }
    } catch (err) {
      fail(file.name, err)
    }
  }
  if (!found.length) return { activities: [], errors }

  const near = await nearWorkouts(userId, timezone, found)
  const activities: ImportActivity[] = []
  const matched = new Set<string>()
  // If two files hold the same activity, the file with more data counts.
  for (const activity of found.sort((a, b) => detail(b) - detail(a))) {
    const imported = near.find((w) => isImported(activity, w))
    const same = activities.find((a) => isSameActivity(a, activity))
    const similar = near.find((w) => !matched.has(w.id) && isSimilar(activity, w))
    let match: ImportActivity['match'] = { status: 'new' }
    if (imported) match = { status: 'imported', workoutId: imported.id, label: workoutLabel(imported) }
    else if (same) match = { status: 'imported', label: `Same activity as ${same.fileName}` }
    else if (similar) {
      match = { status: 'similar', workoutId: similar.id, label: workoutLabel(similar) }
      matched.add(similar.id)
    }
    activities.push({ ...activity, match })
  }
  activities.sort((a, b) => b.startedAt.localeCompare(a.startedAt))

  const [workouts, done] = await Promise.all([loadWorkouts(userId, timezone), doneSessions(userId, timezone)])
  const added = activities.filter((a) => a.match.status === 'new')
  // The stored workouts come first, so that they keep their sessions.
  const sessions = done([...workouts, ...added.map((a) => ({ id: a.key, type: a.type, date: a.date }))])
  for (const activity of added) {
    const session = sessions.find((s) => s.workoutId === activity.key)
    if (session) activity.planSession = { id: session.id, day: session.day, title: sessionTitle(session) }
  }
  return { activities, errors }
}

const sessionTitle = ({ type, description }: PlanSessionStatus) =>
  description.split(/[;,\n(:]/)[0].trim().slice(0, 80).toWellFormed() || type

export interface ImportResult {
  importId: string
  added: number
  updated: number
  skipped: number
  sessionsDone: number
}

/** Saves the confirmed activities. Throws an ImportError, and saves nothing, if one of them is not valid. */
export async function saveImport(userId: string, timezone: string, input: unknown[]): Promise<ImportResult> {
  const confirmed = input.map((item) => {
    if (typeof item !== 'object' || item === null) throw new ImportError('An activity is not correct.')
    const { action, match, ...fields } = item as Record<string, unknown>
    if (action !== 'add' && action !== 'update') throw new ImportError('The action must be "add" or "update".')
    const target = action === 'update' ? (match as { workoutId?: unknown } | undefined)?.workoutId : undefined
    return { activity: checkActivity(fields, timezone), action, target }
  })
  const importId = crypto.randomUUID()
  const addedIds = new Set<string>()
  let updated = 0

  await getSql().begin(async (transaction) => {
    const tx = transaction as unknown as Sql // the postgres types drop the call signature
    // Two imports of one user run one after the other.
    await tx`SELECT 1 FROM users WHERE id = ${userId} FOR NO KEY UPDATE`
    const workouts = await nearWorkouts(userId, timezone, confirmed.map((c) => c.activity), tx)
    for (const { activity, action, target } of confirmed) {
      if (workouts.some((w) => isImported(activity, w))) continue
      const data = workoutData(activity)
      if (action === 'add') {
        const row = { ...data, source: 'import' as const, import_id: importId }
        const [{ id }] = await tx`
          INSERT INTO skill_data (user_id, skill_id, entity_type, data, created_at)
          VALUES (${userId}, 'fitness', 'workout', ${tx.json(row as Record<string, any>)}, ${activity.startedAt}::timestamptz)
          RETURNING id
        `
        addedIds.add(id)
        workouts.push({ ...row, id })
        continue
      }
      const index = workouts.findIndex((w) => w.id === target && isSimilar(activity, w))
      if (index < 0) continue
      const merged = fillAbsent(workouts[index], data)
      const { id, ...fields } = merged
      const rows = await tx`
        UPDATE skill_data SET data = ${tx.json(fields as Record<string, any>)} || jsonb_strip_nulls(data), updated_at = now()
        WHERE id = ${id} AND user_id = ${userId}
        RETURNING id
      `
      updated += rows.length
      workouts[index] = merged
    }
  })

  const [workouts, done] = await Promise.all([loadWorkouts(userId, timezone), doneSessions(userId, timezone)])
  const before = new Set(done(workouts.filter((w) => !addedIds.has(w.id))).map((s) => s.id))
  return {
    importId,
    added: addedIds.size,
    updated,
    skipped: confirmed.length - addedIds.size - updated,
    sessionsDone: done(workouts).filter((s) => !before.has(s.id)).length,
  }
}

/** The values of the user stay. The pace must agree with the final distance and duration. */
function fillAbsent(workout: Workout, data: Partial<Workout>): Workout {
  const merged: Record<string, unknown> = { ...workout }
  for (const [key, value] of Object.entries(data)) merged[key] ??= value
  const { duration_min: minutes, distance_km: km } = merged as unknown as Workout
  merged.pace_per_km = workout.pace_per_km ?? (minutes && km ? formatPace(minutes, km) : undefined)
  return merged as unknown as Workout
}

/** Deletes the workouts that an import added. Workouts that it updated stay. */
export async function deleteImport(userId: string, importId: string): Promise<number> {
  const rows = await getSql()`
    DELETE FROM skill_data
    WHERE user_id = ${userId} AND skill_id = 'fitness' AND entity_type = 'workout' AND data->>'import_id' = ${importId}
    RETURNING id
  `
  return rows.length
}
