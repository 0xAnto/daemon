import { eq, and, desc } from 'drizzle-orm'
import { skillData } from '@daemon/db'
import type { Db } from '@daemon/db'

export class StructuredDataStore {
  constructor(private db: Db) {}

  async query(userId: string, skillId: string, entityType: string, limit = 10): Promise<{ id: string; entityType: string; data: Record<string, unknown>; createdAt: Date }[]> {
    const rows = await this.db
      .select()
      .from(skillData)
      .where(
        and(
          eq(skillData.userId, userId),
          eq(skillData.skillId, skillId),
          eq(skillData.entityType, entityType),
        ),
      )
      .orderBy(desc(skillData.createdAt))
      .limit(limit)

    return rows.map((r) => ({
      id: r.id,
      entityType: r.entityType,
      data: r.data as Record<string, unknown>,
      createdAt: r.createdAt,
    }))
  }

  async insert(userId: string, skillId: string, entityType: string, data: Record<string, unknown>): Promise<string> {
    const [row] = await this.db
      .insert(skillData)
      .values({ userId, skillId, entityType, data })
      .returning({ id: skillData.id })

    return row.id
  }
}
