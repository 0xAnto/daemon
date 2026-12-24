import postgres from 'postgres'
import type { Sql } from './client'

/** Creates or updates all tables. Safe to run again. */
export async function migrate(sql: Sql): Promise<void> {
  // Enable pgvector extension
  await sql`CREATE EXTENSION IF NOT EXISTS vector`

  // Users table — single owner, no auth columns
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
      memory_type TEXT NOT NULL DEFAULT 'working',
      created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
      accessed_at TIMESTAMPTZ DEFAULT now() NOT NULL,
      metadata JSONB DEFAULT '{}' NOT NULL
    )
  `
  await sql`CREATE INDEX IF NOT EXISTS idx_episodes_user_time ON episodes(user_id, created_at DESC)`
  await sql`CREATE INDEX IF NOT EXISTS idx_episodes_memory_type ON episodes(user_id, memory_type, created_at DESC)`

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

  // Sessions table (client-owned session IDs)
  await sql`
    CREATE TABLE IF NOT EXISTS sessions (
      id UUID PRIMARY KEY,
      user_id UUID NOT NULL REFERENCES users(id),
      title TEXT,
      created_at TIMESTAMPTZ DEFAULT now(),
      last_activity TIMESTAMPTZ DEFAULT now()
    )
  `
  await sql`CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id, last_activity DESC)`

  // Reply metadata: tool calls, cited sources, run id
  await sql`ALTER TABLE messages ADD COLUMN IF NOT EXISTS metadata JSONB DEFAULT '{}' NOT NULL`

  // The vector search uses only the rows of its own model. Older rows have NULL here.
  await sql`ALTER TABLE episodes ADD COLUMN IF NOT EXISTS embedding_model TEXT`

  // Fitness knowledge base. Shared by all users.
  await sql`
    CREATE TABLE IF NOT EXISTS knowledge_chunks (
      id TEXT PRIMARY KEY,
      doc_slug TEXT NOT NULL,
      title TEXT NOT NULL,
      section TEXT NOT NULL,
      topic TEXT NOT NULL,
      content TEXT NOT NULL,
      source_name TEXT NOT NULL,
      source_url TEXT NOT NULL,
      content_hash TEXT NOT NULL,
      embedding vector(1536) NOT NULL,
      tsv tsvector GENERATED ALWAYS AS (
        setweight(to_tsvector('english', title || ' ' || section), 'A') ||
        setweight(to_tsvector('english', content), 'B')
      ) STORED
    )
  `
  await sql`CREATE INDEX IF NOT EXISTS idx_knowledge_tsv ON knowledge_chunks USING gin(tsv)`

  // One row for each chat turn, with its steps
  await sql`
    CREATE TABLE IF NOT EXISTS agent_runs (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id),
      session_id UUID NOT NULL,
      status TEXT NOT NULL DEFAULT 'running',
      model TEXT NOT NULL,
      message TEXT NOT NULL,
      steps JSONB DEFAULT '[]' NOT NULL,
      input_tokens INTEGER DEFAULT 0 NOT NULL,
      output_tokens INTEGER DEFAULT 0 NOT NULL,
      cost_usd DOUBLE PRECISION,
      latency_ms INTEGER,
      error TEXT,
      created_at TIMESTAMPTZ DEFAULT now() NOT NULL
    )
  `
  await sql`CREATE INDEX IF NOT EXISTS idx_agent_runs_user ON agent_runs(user_id, created_at DESC)`

  // Tool calls that wait for the user's decision
  await sql`
    CREATE TABLE IF NOT EXISTS approvals (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id),
      session_id UUID NOT NULL,
      tool_name TEXT NOT NULL,
      args JSONB NOT NULL,
      summary TEXT NOT NULL,
      timezone TEXT DEFAULT 'UTC' NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
      resolved_at TIMESTAMPTZ
    )
  `
  await sql`CREATE INDEX IF NOT EXISTS idx_approvals_session ON approvals(user_id, session_id, status)`
}

if (import.meta.main) {
  const sql = postgres(process.env.DATABASE_URL ?? 'postgres://daemon:daemon@localhost:5432/daemon', { onnotice: () => {} })
  try {
    await migrate(sql)
    console.log('Migrations complete.')
  } catch (err) {
    console.error('Migration failed:', err)
    process.exitCode = 1
  } finally {
    await sql.end()
  }
}
