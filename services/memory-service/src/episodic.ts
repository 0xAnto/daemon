import { eq, desc, sql } from 'drizzle-orm'
import { episodes } from '@daemon/db'
import { getRawSql, type Db } from '@daemon/db'
import { generateEmbedding } from './embeddings'
import type { Episode } from '@daemon/shared'

export class EpisodicMemoryStore {
  constructor(private db: Db) {}

  async search(userId: string, query: string, limit = 10): Promise<(Episode & { relevanceScore: number })[]> {
    const queryEmbedding = await generateEmbedding(query)
    const sql$ = getRawSql()

    // Hybrid retrieval: semantic similarity + recency + importance
    const vectorStr = `[${queryEmbedding.join(',')}]`
    const rows = await sql$`
      SELECT *,
        CASE
          WHEN embedding IS NOT NULL THEN
            (1 - (embedding <=> ${vectorStr}::vector)) * 0.5 +
            (1.0 / (1 + EXTRACT(EPOCH FROM now() - created_at) / 86400)) * 0.3 +
            importance * 0.2
          ELSE
            (1.0 / (1 + EXTRACT(EPOCH FROM now() - created_at) / 86400)) * 0.6 +
            importance * 0.4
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
      embedding: null, // Don't return embeddings to save memory
      importance: r.importance,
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
  }): Promise<string> {
    const [row] = await this.db
      .insert(episodes)
      .values({
        userId,
        skillId: episode.skillId ?? null,
        type: episode.type,
        content: episode.content,
        importance: episode.importance ?? 0.5,
        metadata: episode.metadata ?? {},
        embedding: episode.embedding ?? null,
      })
      .returning({ id: episodes.id })

    return row.id
  }

  async getRecent(userId: string, limit = 5): Promise<Episode[]> {
    const rows = await this.db
      .select()
      .from(episodes)
      .where(eq(episodes.userId, userId))
      .orderBy(desc(episodes.createdAt))
      .limit(limit)

    return rows.map((r) => ({
      id: r.id,
      userId: r.userId,
      skillId: r.skillId,
      type: r.type as Episode['type'],
      content: r.content,
      summary: r.summary,
      embedding: null,
      importance: r.importance,
      createdAt: r.createdAt,
      accessedAt: r.accessedAt,
      metadata: r.metadata as Record<string, unknown>,
    }))
  }
}
