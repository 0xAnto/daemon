import type { Sql } from '@daemon/db'

export class StructuredDataStore {
  constructor(private sql: Sql) {}

  async query(userId: string, skillId: string, entityType: string, limit = 10): Promise<{ id: string; entityType: string; data: Record<string, unknown>; createdAt: Date }[]> {
    const rows = await this.sql`
      SELECT id, entity_type, data, created_at
      FROM skill_data
      WHERE user_id = ${userId} AND skill_id = ${skillId} AND entity_type = ${entityType}
      ORDER BY created_at DESC
      LIMIT ${limit}
    `

    return rows.map((r: any) => ({
      id: r.id,
      entityType: r.entity_type,
      data: r.data as Record<string, unknown>,
      createdAt: r.created_at,
    }))
  }

  async insert(userId: string, skillId: string, entityType: string, data: Record<string, unknown>): Promise<string> {
    const [row] = await this.sql`
      INSERT INTO skill_data (user_id, skill_id, entity_type, data)
      VALUES (${userId}, ${skillId}, ${entityType}, ${this.sql.json(data as Record<string, any>)})
      RETURNING id
    `

    return row.id
  }
}
