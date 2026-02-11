import { eq } from 'drizzle-orm'
import { profileMemory } from '@daemon/db'
import type { Db } from '@daemon/db'
import type { ProfileFact } from '@daemon/shared'

export class ProfileMemoryStore {
  constructor(private db: Db) {}

  async getAll(userId: string): Promise<ProfileFact[]> {
    const rows = await this.db
      .select()
      .from(profileMemory)
      .where(eq(profileMemory.userId, userId))

    return rows.map((r) => ({
      id: r.id,
      userId: r.userId,
      category: r.category,
      key: r.key,
      value: r.value,
      confidence: r.confidence,
      source: r.source as ProfileFact['source'],
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    }))
  }

  async upsert(userId: string, fact: { category: string; key: string; value: string; source: string; confidence?: number }): Promise<void> {
    await this.db
      .insert(profileMemory)
      .values({
        userId,
        category: fact.category,
        key: fact.key,
        value: fact.value,
        source: fact.source,
        confidence: fact.confidence ?? 1.0,
      })
      .onConflictDoUpdate({
        target: [profileMemory.userId, profileMemory.category, profileMemory.key],
        set: {
          value: fact.value,
          confidence: fact.confidence ?? 1.0,
          updatedAt: new Date(),
        },
      })
  }
}
