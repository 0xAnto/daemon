import type { Sql } from '@daemon/db'
import { generateEmbedding } from './embeddings'
import type { Episode } from '@daemon/shared'

export class EpisodicMemoryStore {
  constructor(private sql: Sql) {}

  async search(userId: string, query: string, limit = 10): Promise<(Episode & { relevanceScore: number })[]> {
    const queryEmbedding = await generateEmbedding(query)
    // A zero vector means embeddings are unavailable (no API key / API error).
    // Cosine distance to a zero vector is undefined (NaN), which would corrupt
    // ranking — so fall back to recency + importance only.
    const hasEmbedding = queryEmbedding.some((v) => v !== 0)
    const vectorStr = `[${queryEmbedding.join(',')}]`

    const rows = hasEmbedding
      ? await this.sql`
      SELECT *,
        CASE
          WHEN embedding IS NOT NULL THEN
            (1 - (embedding <=> ${vectorStr}::vector)) * 0.5 +
            (1.0 / (1 + EXTRACT(EPOCH FROM now() - created_at) / 86400)) * 0.3 +
            importance * 0.2 +
            CASE memory_type
              WHEN 'semantic' THEN 0.15
              WHEN 'episodic' THEN 0.10
              ELSE 0.0
            END
          ELSE
            (1.0 / (1 + EXTRACT(EPOCH FROM now() - created_at) / 86400)) * 0.6 +
            importance * 0.4 +
            CASE memory_type
              WHEN 'semantic' THEN 0.15
              WHEN 'episodic' THEN 0.10
              ELSE 0.0
            END
        END AS relevance_score
      FROM episodes
      WHERE user_id = ${userId}
      ORDER BY relevance_score DESC
      LIMIT ${limit}
    `
      : await this.sql`
      SELECT *,
        (1.0 / (1 + EXTRACT(EPOCH FROM now() - created_at) / 86400)) * 0.6 +
        importance * 0.4 +
        CASE memory_type
          WHEN 'semantic' THEN 0.15
          WHEN 'episodic' THEN 0.10
          ELSE 0.0
        END AS relevance_score
      FROM episodes
      WHERE user_id = ${userId}
      ORDER BY relevance_score DESC
      LIMIT ${limit}
    `

    return rows.map((r: any) => ({
      id: r.id,
      userId: r.user_id,
      skillId: r.skill_id,
      type: r.type,
      content: r.content,
      summary: r.summary,
      embedding: null,
      importance: r.importance,
      memoryType: r.memory_type,
      createdAt: r.created_at,
      accessedAt: r.accessed_at,
      metadata: r.metadata ?? {},
      relevanceScore: parseFloat(r.relevance_score),
    }))
  }

  async create(userId: string, episode: {
    skillId?: string
    type: Episode['type']
    content: string
    importance?: number
    metadata?: Record<string, unknown>
    embedding?: number[]
    memoryType?: Episode['memoryType']
  }): Promise<string> {
    const importance = episode.importance ?? 0.5
    const metadata = episode.metadata ?? {}
    const embedding = episode.embedding ? `[${episode.embedding.join(',')}]` : null
    const memoryType = episode.memoryType ?? 'working'

    const [row] = await this.sql`
      INSERT INTO episodes (user_id, skill_id, type, content, importance, metadata, embedding, memory_type)
      VALUES (${userId}, ${episode.skillId ?? null}, ${episode.type}, ${episode.content}, ${importance}, ${this.sql.json(metadata as Record<string, any>)}, ${embedding}::vector, ${memoryType})
      RETURNING id
    `

    return row.id
  }

  async getRecent(userId: string, limit = 5, memoryType?: Episode['memoryType']): Promise<Episode[]> {
    const rows = memoryType
      ? await this.sql`
          SELECT id, user_id, skill_id, type, content, summary, importance, memory_type, created_at, accessed_at, metadata
          FROM episodes
          WHERE user_id = ${userId} AND memory_type = ${memoryType}
          ORDER BY created_at DESC
          LIMIT ${limit}
        `
      : await this.sql`
          SELECT id, user_id, skill_id, type, content, summary, importance, memory_type, created_at, accessed_at, metadata
          FROM episodes
          WHERE user_id = ${userId}
          ORDER BY created_at DESC
          LIMIT ${limit}
        `

    return rows.map((r: any) => ({
      id: r.id,
      userId: r.user_id,
      skillId: r.skill_id,
      type: r.type as Episode['type'],
      content: r.content,
      summary: r.summary,
      embedding: null,
      importance: r.importance,
      memoryType: r.memory_type,
      createdAt: r.created_at,
      accessedAt: r.accessed_at,
      metadata: r.metadata as Record<string, unknown>,
    }))
  }

  async getStaleWorking(userId: string, olderThan: Date): Promise<Episode[]> {
    const rows = await this.sql`
      SELECT id, user_id, skill_id, type, content, summary, importance, memory_type, created_at, accessed_at, metadata
      FROM episodes
      WHERE user_id = ${userId} AND memory_type = 'working' AND created_at < ${olderThan}
      ORDER BY created_at ASC
    `

    return rows.map((r: any) => ({
      id: r.id,
      userId: r.user_id,
      skillId: r.skill_id,
      type: r.type as Episode['type'],
      content: r.content,
      summary: r.summary,
      embedding: null,
      importance: r.importance,
      memoryType: r.memory_type as Episode['memoryType'],
      createdAt: r.created_at,
      accessedAt: r.accessed_at,
      metadata: r.metadata as Record<string, unknown>,
    }))
  }

  async deleteByIds(ids: string[]): Promise<void> {
    if (ids.length === 0) return
    await this.sql`DELETE FROM episodes WHERE id = ANY(${ids})`
  }
}
