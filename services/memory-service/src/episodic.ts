import type { Sql } from '@daemon/db'
import { EMBEDDING_MODEL, generateEmbedding } from './embeddings'
import type { Episode } from '@daemon/shared'

/**
 * An episode with a lower cosine similarity to the query is not related to it. Measured with `EMBEDDING_MODEL`:
 * related pairs had 0.55 or more, pairs on different subjects had 0.42 or less.
 */
const MIN_SIMILARITY = 0.45

// All columns but the embedding, which is large
const COLUMNS = [
  'id', 'user_id', 'skill_id', 'type', 'content', 'summary', 'importance', 'memory_type', 'created_at', 'accessed_at', 'metadata',
]

export class EpisodicMemoryStore {
  constructor(private sql: Sql) {}

  /**
   * The best episodes for a query. An episode without an embedding of the current model has no known relation to the query,
   * so it is a result only when the query has no embedding either. Then recency and importance decide.
   * `current` leaves out the episodes of the current session that are newer than the start of its history window.
   */
  async search(
    userId: string,
    query: string,
    { limit = 10, current }: { limit?: number; current?: { sessionId: string; windowStart: Date } } = {},
  ): Promise<(Episode & { relevanceScore: number })[]> {
    const { sql } = this
    const embedding = await generateEmbedding(query, 'query')
    const similarity = embedding && sql`(1 - (embedding <=> ${`[${embedding.join(',')}]`}::vector))`
    const recency = sql`(1.0 / (1 + EXTRACT(EPOCH FROM now() - created_at) / 86400))`

    const rows = await sql`
      SELECT ${sql(COLUMNS)},
        ${similarity
          ? sql`${similarity} * 0.5 + ${recency} * 0.3 + importance * 0.2`
          : sql`${recency} * 0.6 + importance * 0.4`} +
        CASE memory_type WHEN 'semantic' THEN 0.15 WHEN 'episodic' THEN 0.10 ELSE 0.0 END AS relevance_score
      FROM episodes
      WHERE user_id = ${userId}
        ${similarity ? sql`AND embedding_model = ${EMBEDDING_MODEL} AND ${similarity} >= ${MIN_SIMILARITY}` : sql``}
        ${current ? sql`AND (metadata->>'session_id' IS DISTINCT FROM ${current.sessionId} OR created_at < ${current.windowStart})` : sql``}
      ORDER BY relevance_score DESC
      LIMIT ${limit}
    `

    return rows.map((r) => ({ ...toEpisode(r), relevanceScore: Number(r.relevance_score) }))
  }

  async create(userId: string, episode: {
    skillId?: string
    type: Episode['type']
    content: string
    importance?: number
    metadata?: Record<string, unknown>
    embedding?: number[] | null
    memoryType?: Episode['memoryType']
  }): Promise<string> {
    const importance = episode.importance ?? 0.5
    const metadata = episode.metadata ?? {}
    const embedding = episode.embedding ? `[${episode.embedding.join(',')}]` : null
    const memoryType = episode.memoryType ?? 'working'

    const [row] = await this.sql`
      INSERT INTO episodes (user_id, skill_id, type, content, importance, metadata, embedding, embedding_model, memory_type)
      VALUES (${userId}, ${episode.skillId ?? null}, ${episode.type}, ${episode.content}, ${importance}, ${this.sql.json(metadata as Record<string, any>)}, ${embedding}::vector, ${embedding && EMBEDDING_MODEL}, ${memoryType})
      RETURNING id
    `

    return row.id
  }

  async getRecent(userId: string, limit = 5): Promise<Episode[]> {
    const rows = await this.sql`
      SELECT ${this.sql(COLUMNS)} FROM episodes
      WHERE user_id = ${userId}
      ORDER BY created_at DESC
      LIMIT ${limit}
    `
    return rows.map(toEpisode)
  }

  async getStaleWorking(userId: string, olderThan: Date): Promise<Episode[]> {
    const rows = await this.sql`
      SELECT ${this.sql(COLUMNS)} FROM episodes
      WHERE user_id = ${userId} AND memory_type = 'working' AND created_at < ${olderThan}
      ORDER BY created_at ASC
    `
    return rows.map(toEpisode)
  }

  async deleteByIds(ids: string[]): Promise<void> {
    if (ids.length === 0) return
    await this.sql`DELETE FROM episodes WHERE id = ANY(${ids})`
  }
}

function toEpisode(r: Record<string, any>): Episode {
  return {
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
  }
}
