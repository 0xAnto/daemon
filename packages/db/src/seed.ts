import postgres from 'postgres'
import { addDays, dateIn, mondayOf } from '../../../skills/fitness/src/domain/dates'
import { formatPace } from '../../../skills/fitness/src/domain/workout'

const url = process.env.DATABASE_URL ?? 'postgres://daemon:daemon@localhost:5432/daemon'
const sql = postgres(url)

// Single-owner personal OS — fixed UUIDs
const OWNER_ID = '00000000-0000-0000-0000-000000000001'
const AGENT_ID = '00000000-0000-0000-0000-000000000002'

const GOAL = 'Run 10 km under 55 minutes and bench press 80 kg'
const PLAN_WEEKS = 8

/** Demo data relative to today: 5 full weeks of history plus this week. */
function demoData() {
  const today = dateIn(Intl.DateTimeFormat().resolvedOptions().timeZone)
  const monday = mondayOf(today)
  const planStart = addDays(monday, -14)
  const missed = addDays(monday, -4) // Thursday of last week

  const workouts: Record<string, unknown>[] = []
  for (let week = 0; week < 6; week++) {
    const start = addDays(monday, (week - 5) * 7)
    const run = (day: number, distance_km: number, duration_min: number) => ({
      date: addDays(start, day),
      type: 'run',
      distance_km,
      duration_min,
      pace_per_km: formatPace(duration_min, distance_km),
    })
    const lift = (day: number, exercises: unknown[]) => ({
      date: addDays(start, day),
      type: 'strength',
      duration_min: 45,
      exercises,
    })
    const sets = (count: number, reps: number, weight_kg?: number) =>
      Array.from({ length: count }, () => ({ reps, weight_kg }))

    workouts.push(
      run(0, 5, 31 - week * 0.4),
      lift(1, [
        { name: 'Bench press', sets: sets(3, 5, 60 + week * 2.5) },
        { name: 'Pull-up', sets: sets(3, 4 + week) },
      ]),
      run(3, 6 + week * 0.4, 37 + week * 2),
      lift(5, [
        { name: 'Squat', sets: sets(3, 5, 80 + week * 2.5) },
        { name: 'Overhead press', sets: sets(3, 8, 35 + week) },
      ]),
    )
  }

  const schedule = Array.from({ length: PLAN_WEEKS }, (_, i) => ({
    week: i + 1,
    focus: i < 3 ? 'Base building' : i < 6 ? 'Threshold and heavier lifts' : i === 6 ? 'Race pace' : 'Taper and test',
    sessions: [
      { day: 'Monday', type: 'run', description: 'Easy run', distance_km: 5, intensity: 'easy' },
      { day: 'Tuesday', type: 'strength', description: 'Bench press 3x5 and pull-ups', duration_min: 45, intensity: 'hard' },
      { day: 'Wednesday', type: 'rest', description: 'Rest day', intensity: 'rest' },
      { day: 'Thursday', type: 'run', description: 'Tempo run', distance_km: 6 + Math.min(i, 5) * 0.5, intensity: 'hard' },
      { day: 'Saturday', type: 'strength', description: 'Squat 3x5 and overhead press 3x8', duration_min: 45, intensity: 'moderate' },
    ],
  }))

  return {
    workouts: workouts.filter((w) => (w.date as string) < today && w.date !== missed),
    plan: {
      name: '10K + strength',
      goal: GOAL,
      weeks: PLAN_WEEKS,
      sessions_per_week: 4,
      start_date: planStart,
      schedule,
      created_by_ai: true,
      active: true,
    },
  }
}

async function seed() {
  const [existing] = await sql`
    SELECT EXISTS (SELECT 1 FROM messages WHERE user_id = ${OWNER_ID})
        OR EXISTS (SELECT 1 FROM skill_data WHERE user_id = ${OWNER_ID})
        OR EXISTS (SELECT 1 FROM profile_memory WHERE user_id = ${OWNER_ID})
        OR EXISTS (SELECT 1 FROM episodes WHERE user_id = ${OWNER_ID}) AS has_data
  `
  if (existing.has_data && !process.argv.includes('--reset')) {
    console.error('The owner already has data. Nothing changed.')
    console.error('To delete them and load the demo data, run: bun run db:seed --reset')
    process.exitCode = 1
    return
  }

  console.log('Seeding owner + demo data...')
  const { workouts, plan } = demoData()
  const facts: [string, string, string][] = [
    ['personal', 'name', 'You'],
    ['goals', 'fitness_goal', GOAL],
    ['fitness', 'level', 'Intermediate, 4 sessions/week'],
  ]

  await sql.begin(async (transaction) => {
    const tx = transaction as unknown as typeof sql // the postgres types drop the call signature
    await tx`DELETE FROM approvals WHERE user_id = ${OWNER_ID}`
    await tx`DELETE FROM agent_runs WHERE user_id = ${OWNER_ID}`
    await tx`DELETE FROM messages WHERE user_id = ${OWNER_ID}`
    await tx`DELETE FROM sessions WHERE user_id = ${OWNER_ID}`
    await tx`DELETE FROM skill_data WHERE user_id = ${OWNER_ID}`
    await tx`DELETE FROM profile_memory WHERE user_id = ${OWNER_ID}`
    await tx`DELETE FROM episodes WHERE user_id = ${OWNER_ID}`

    await tx`
      INSERT INTO users (id, email, name)
      VALUES (${OWNER_ID}, 'owner@daemon.local', 'You')
      ON CONFLICT (id) DO UPDATE SET name = 'You'
    `
    await tx`
      INSERT INTO agents (id, user_id, name, active_skills, current_mode)
      VALUES (${AGENT_ID}, ${OWNER_ID}, 'Daemon', ARRAY['fitness'], 'fitness')
      ON CONFLICT (user_id) DO UPDATE SET active_skills = ARRAY['fitness'], current_mode = 'fitness'
    `
    for (const [category, key, value] of facts) {
      await tx`
        INSERT INTO profile_memory (user_id, category, key, value, source)
        VALUES (${OWNER_ID}, ${category}, ${key}, ${value}, 'seed')
      `
    }
    for (const workout of workouts) {
      await tx`
        INSERT INTO skill_data (user_id, skill_id, entity_type, data, created_at)
        VALUES (${OWNER_ID}, 'fitness', 'workout', ${tx.json(workout as Record<string, any>)}, ${`${workout.date}T12:00:00Z`}::timestamptz)
      `
    }
    await tx`
      INSERT INTO skill_data (user_id, skill_id, entity_type, data)
      VALUES (${OWNER_ID}, 'fitness', 'training_plan', ${tx.json(plan as Record<string, any>)})
    `
  })

  console.log(`Seed complete: ${workouts.length} workouts, 1 active plan, ${facts.length} profile facts.`)
}

try {
  await seed()
} catch (err) {
  console.error('Seed failed:', err)
  process.exitCode = 1
} finally {
  await sql.end()
}
