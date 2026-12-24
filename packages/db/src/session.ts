import type { Sql } from './client'

/**
 * Runs `work` in a transaction if the session exists. A delete of the session waits until `work` ends, so it also deletes
 * the new rows. Returns null, without a call of `work`, if the session is gone.
 */
export async function withSession<T>(sql: Sql, userId: string, sessionId: string, work: (tx: Sql) => Promise<T>): Promise<T | null> {
  const result = await sql.begin(async (transaction) => {
    const tx = transaction as unknown as Sql // the postgres types drop the call signature
    const [session] = await tx`SELECT 1 FROM sessions WHERE id = ${sessionId} AND user_id = ${userId} FOR KEY SHARE`
    return session ? work(tx) : null
  })
  return result as T | null
}
