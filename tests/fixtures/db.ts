import { getSql } from '../../packages/db/src'
import { migrate } from '../../packages/db/src/migrate'

let ready: Promise<void> | null = null

/** The migrated test database. `tests/setup.ts` sets its URL. */
export async function testDb() {
  const sql = getSql()
  ready ??= migrate(sql)
  await ready
  return sql
}

/** A chat of the user. Messages, memories, runs, and approvals need one. */
export async function createTestSession(userId: string): Promise<string> {
  const sql = await testDb()
  const id = crypto.randomUUID()
  await sql`INSERT INTO sessions (id, user_id) VALUES (${id}, ${userId})`
  return id
}

/** A new user for each test, so that tests do not share rows. */
export async function createTestUser(): Promise<string> {
  const sql = await testDb()
  const id = crypto.randomUUID()
  await sql`INSERT INTO users (id, email, name) VALUES (${id}, ${`${id}@test.local`}, 'Test')`
  return id
}
