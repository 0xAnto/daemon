import postgres from 'postgres'

const url = process.env.DATABASE_URL ?? 'postgres://daemon:daemon@localhost:5432/daemon'
const sql = postgres(url)

// Fixed UUIDs for demo data
const DEMO_USER_ID = '00000000-0000-0000-0000-000000000001'
const DEMO_AGENT_ID = '00000000-0000-0000-0000-000000000002'

async function seed() {
  console.log('Seeding demo data...')

  // Clean all stale demo data before re-seeding
  console.log('  Cleaning stale demo data...')
  await sql`DELETE FROM messages WHERE user_id = ${DEMO_USER_ID}`
  await sql`DELETE FROM skill_data WHERE user_id = ${DEMO_USER_ID}`
  await sql`DELETE FROM profile_memory WHERE user_id = ${DEMO_USER_ID}`
  await sql`DELETE FROM episodes WHERE user_id = ${DEMO_USER_ID}`
  await sql`DELETE FROM auth_sessions WHERE user_id = ${DEMO_USER_ID}`

  // Hash default password for demo user
  const passwordHash = await Bun.password.hash('demo1234')

  // Upsert demo user (with fresh password hash)
  await sql`
    INSERT INTO users (id, email, name, password_hash)
    VALUES (${DEMO_USER_ID}, 'demo@daemon.ai', 'Demo User', ${passwordHash})
    ON CONFLICT (id) DO UPDATE SET password_hash = ${passwordHash}, name = 'Demo User'
  `

  // Upsert demo agent
  await sql`
    INSERT INTO agents (id, user_id, name, active_skills, current_mode)
    VALUES (${DEMO_AGENT_ID}, ${DEMO_USER_ID}, 'Daemon', ARRAY['fitness', 'reminders', 'learning'], 'chat')
    ON CONFLICT (user_id) DO UPDATE SET active_skills = ARRAY['fitness', 'reminders', 'learning']
  `

  // Seed billing plans
  console.log('  Seeding billing plans...')
  await sql`
    INSERT INTO billing_plans (id, name, price_cents, daily_message_limit, monthly_token_limit, model_tier, features)
    VALUES
      ('free', 'Free', 0, 50, NULL, 'fast', '{"skills": 3}'),
      ('pro', 'Pro', 1000, NULL, NULL, 'standard', '{"skills": "unlimited", "priority_support": true}'),
      ('power', 'Power', 2500, NULL, NULL, 'powerful', '{"skills": "unlimited", "priority_support": true, "advanced_models": true}')
    ON CONFLICT (id) DO NOTHING
  `

  // Ensure demo user has a subscription
  await sql`
    INSERT INTO user_subscriptions (user_id, plan_id)
    VALUES (${DEMO_USER_ID}, 'free')
    ON CONFLICT (user_id) DO NOTHING
  `

  console.log('Seed complete.')
  console.log(`  Demo user: ${DEMO_USER_ID} (demo@daemon.ai / demo1234)`)
  console.log(`  Demo agent: ${DEMO_AGENT_ID}`)
  await sql.end()
}

seed().catch((err) => {
  console.error('Seed failed:', err)
  process.exit(1)
})
