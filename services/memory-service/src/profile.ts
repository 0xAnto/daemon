import type { Sql } from '@daemon/db'
import type { ProfileFact } from '@daemon/shared'

export class ProfileMemoryStore {
  constructor(private sql: Sql) {}

  async getAll(userId: string): Promise<ProfileFact[]> {
    const rows = await this.sql`
      SELECT id, user_id, category, key, value, confidence, source, created_at, updated_at
      FROM profile_memory
      WHERE user_id = ${userId}
    `

    return rows.map((r: any) => ({
      id: r.id,
      userId: r.user_id,
      category: r.category,
      key: r.key,
      value: r.value,
      confidence: r.confidence,
      source: r.source as ProfileFact['source'],
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }))
  }

  async upsert(userId: string, fact: { category: string; key: string; value: string; source: string; confidence?: number }): Promise<void> {
    const confidence = fact.confidence ?? 1.0
    await this.sql`
      INSERT INTO profile_memory (user_id, category, key, value, source, confidence)
      VALUES (${userId}, ${fact.category}, ${fact.key}, ${fact.value}, ${fact.source}, ${confidence})
      ON CONFLICT (user_id, category, key)
      DO UPDATE SET value = ${fact.value}, confidence = ${confidence}, updated_at = now()
    `
  }

  async remove(userId: string, category: string, key: string): Promise<boolean> {
    const result = await this.sql`
      DELETE FROM profile_memory
      WHERE user_id = ${userId} AND category = ${category} AND key = ${key}
      RETURNING id
    `
    return result.length > 0
  }
}
