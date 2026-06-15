import postgres from 'postgres'

const url = process.env.DATABASE_URL ?? 'postgres://daemon:daemon@localhost:5432/daemon'
const sql = postgres(url)

// Single-owner personal OS — fixed UUIDs
const OWNER_ID = '00000000-0000-0000-0000-000000000001'
const AGENT_ID = '00000000-0000-0000-0000-000000000002'

// Sample workouts over the last ~2 weeks so the dashboard renders with real data
const WORKOUTS = [
  { type: 'run', duration_min: 32, distance_km: 5.2, daysAgo: 0 },
  { type: 'strength', duration_min: 45, distance_km: null, daysAgo: 1 },
  { type: 'run', duration_min: 28, distance_km: 4.6, daysAgo: 2 },
  { type: 'cycling', duration_min: 60, distance_km: 22.0, daysAgo: 4 },
  { type: 'run', duration_min: 50, distance_km: 8.1, daysAgo: 6 },
  { type: 'strength', duration_min: 40, distance_km: null, daysAgo: 8 },
  { type: 'run', duration_min: 35, distance_km: 6.0, daysAgo: 10 },
  { type: 'yoga', duration_min: 30, distance_km: null, daysAgo: 12 },
]

async function seed() {
  console.log('Seeding owner + sample data...')

  // Clean stale data
  await sql`DELETE FROM messages WHERE user_id = ${OWNER_ID}`
  await sql`DELETE FROM skill_data WHERE user_id = ${OWNER_ID}`
  await sql`DELETE FROM profile_memory WHERE user_id = ${OWNER_ID}`
  await sql`DELETE FROM episodes WHERE user_id = ${OWNER_ID}`

  // Owner
  await sql`
    INSERT INTO users (id, email, name)
    VALUES (${OWNER_ID}, 'owner@daemon.local', 'You')
    ON CONFLICT (id) DO UPDATE SET name = 'You'
  `

  // Agent — fitness only
  await sql`
    INSERT INTO agents (id, user_id, name, active_skills, current_mode)
    VALUES (${AGENT_ID}, ${OWNER_ID}, 'Daemon', ARRAY['fitness'], 'fitness')
    ON CONFLICT (user_id) DO UPDATE SET active_skills = ARRAY['fitness'], current_mode = 'fitness'
  `

  // Profile facts — what the AI remembers about you
  const facts: [string, string, string][] = [
    ['identity', 'name', 'You'],
    ['fitness', 'goal', 'Run a half marathon under 2 hours'],
    ['fitness', 'level', 'Intermediate runner, 3-4 sessions/week'],
  ]
  for (const [category, key, value] of facts) {
    await sql`
      INSERT INTO profile_memory (user_id, category, key, value, source)
      VALUES (${OWNER_ID}, ${category}, ${key}, ${value}, 'seed')
      ON CONFLICT (user_id, category, key) DO UPDATE SET value = EXCLUDED.value
    `
  }

  // Sample workouts
  for (const w of WORKOUTS) {
    const pace =
      w.distance_km && w.duration_min
        ? (() => {
            const p = w.duration_min / w.distance_km
            const m = Math.floor(p)
            return `${m}:${String(Math.round((p - m) * 60)).padStart(2, '0')}`
          })()
        : null
    const data = {
      type: w.type,
      duration_min: w.duration_min,
      distance_km: w.distance_km,
      pace_per_km: pace,
    }
    await sql`
      INSERT INTO skill_data (user_id, skill_id, entity_type, data, created_at)
      VALUES (${OWNER_ID}, 'fitness', 'workout', ${sql.json(data)}, now() - (${w.daysAgo} || ' days')::interval)
    `
  }

  console.log('Seed complete.')
  console.log(`  Owner: ${OWNER_ID}, ${WORKOUTS.length} workouts, ${facts.length} profile facts`)
  await sql.end()
}

seed().catch((err) => {
  console.error('Seed failed:', err)
  process.exit(1)
})
