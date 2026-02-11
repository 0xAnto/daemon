import postgres from 'postgres'

const url = process.env.DATABASE_URL ?? 'postgres://daemon:daemon@localhost:5432/daemon'
const sql = postgres(url)

async function migrate() {
  console.log('Running migrations...')

  // Enable pgvector extension
  await sql`CREATE EXTENSION IF NOT EXISTS vector`

  // Users table
  await sql`
    CREATE TABLE IF NOT EXISTS users (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
      updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
    )
  `

  // Agents table
  await sql`
    CREATE TABLE IF NOT EXISTS agents (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) UNIQUE,
      name TEXT DEFAULT 'Assistant' NOT NULL,
      personality JSONB DEFAULT '{}' NOT NULL,
      active_skills TEXT[] DEFAULT '{}' NOT NULL,
      current_mode TEXT DEFAULT 'chat' NOT NULL,
      goals JSONB DEFAULT '[]' NOT NULL,
      created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
      updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
    )
  `

  // Profile memory table
  await sql`
    CREATE TABLE IF NOT EXISTS profile_memory (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id),
      category TEXT NOT NULL,
      key TEXT NOT NULL,
      value TEXT NOT NULL,
      confidence REAL DEFAULT 1.0 NOT NULL,
      source TEXT NOT NULL,
      created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
      updated_at TIMESTAMPTZ DEFAULT now() NOT NULL,
      UNIQUE(user_id, category, key)
    )
  `
  await sql`CREATE INDEX IF NOT EXISTS idx_profile_user ON profile_memory(user_id)`

  // Episodes table with pgvector
  await sql`
    CREATE TABLE IF NOT EXISTS episodes (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id),
      skill_id TEXT,
      type TEXT NOT NULL,
      content TEXT NOT NULL,
      summary TEXT,
      embedding vector(1536),
      importance REAL DEFAULT 0.5 NOT NULL,
      created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
      accessed_at TIMESTAMPTZ DEFAULT now() NOT NULL,
      metadata JSONB DEFAULT '{}' NOT NULL
    )
  `
  await sql`CREATE INDEX IF NOT EXISTS idx_episodes_user_time ON episodes(user_id, created_at DESC)`

  // Messages table
  await sql`
    CREATE TABLE IF NOT EXISTS messages (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id),
      session_id UUID NOT NULL,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      skill_id TEXT,
      token_count INTEGER,
      created_at TIMESTAMPTZ DEFAULT now() NOT NULL
    )
  `
  await sql`CREATE INDEX IF NOT EXISTS idx_messages_session ON messages(user_id, session_id, created_at)`

  // Skill data table
  await sql`
    CREATE TABLE IF NOT EXISTS skill_data (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id),
      skill_id TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      data JSONB NOT NULL,
      created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
      updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
    )
  `
  await sql`CREATE INDEX IF NOT EXISTS idx_skill_data_lookup ON skill_data(user_id, skill_id, entity_type, created_at DESC)`

  // Add password_hash column to users
  await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT`

  // Auth sessions table
  await sql`
    CREATE TABLE IF NOT EXISTS auth_sessions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token TEXT NOT NULL UNIQUE,
      expires_at TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ DEFAULT now() NOT NULL
    )
  `
  await sql`CREATE INDEX IF NOT EXISTS idx_auth_sessions_token ON auth_sessions(token)`

  // Reminders table
  await sql`
    CREATE TABLE IF NOT EXISTS reminders (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id),
      title TEXT NOT NULL,
      message TEXT,
      due_at TIMESTAMPTZ NOT NULL,
      recurrence JSONB,
      status TEXT NOT NULL DEFAULT 'pending',
      source TEXT NOT NULL DEFAULT 'user',
      metadata JSONB DEFAULT '{}' NOT NULL,
      created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
      updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
    )
  `
  await sql`CREATE INDEX IF NOT EXISTS idx_reminders_due ON reminders(user_id, due_at) WHERE status = 'pending'`
  await sql`CREATE INDEX IF NOT EXISTS idx_reminders_user_status ON reminders(user_id, status)`

  // Notifications table
  await sql`
    CREATE TABLE IF NOT EXISTS notifications (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id),
      reminder_id UUID REFERENCES reminders(id),
      title TEXT NOT NULL,
      body TEXT,
      read BOOLEAN NOT NULL DEFAULT false,
      created_at TIMESTAMPTZ DEFAULT now() NOT NULL
    )
  `
  await sql`CREATE INDEX IF NOT EXISTS idx_notifications_user_time ON notifications(user_id, created_at DESC)`
  await sql`CREATE INDEX IF NOT EXISTS idx_notifications_unread ON notifications(user_id, read) WHERE read = false`

  console.log('Migrations complete.')
  await sql.end()
}

migrate().catch((err) => {
  console.error('Migration failed:', err)
  process.exit(1)
})
