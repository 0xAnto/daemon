import { getSql } from '@daemon/db'
import { generateEmbedding } from '@daemon/memory-service'
import type { Source } from '@daemon/shared'
import { reciprocalRankFusion } from './fuse'
import { rerank } from './rerank'

export type SearchMode = 'vector' | 'keyword' | 'hybrid' | 'vector+rerank' | 'hybrid+rerank'
export type KnowledgeHit = Source & { content: string }

export interface SearchResult {
  hits: KnowledgeHit[]
  /** True if a step failed and the hits come from the steps that remain. */
  degraded: boolean
}

export interface SearchOptions {
  mode: SearchMode
  limit: number
  /** The query embedding, if the caller already has it. */
  embedding?: number[]
}

const CANDIDATES = 20

export async function search(query: string, { mode, limit, embedding }: SearchOptions): Promise<SearchResult> {
  if (mode === 'keyword') return { hits: await searchKeyword(query, limit), degraded: false }

  const vector = embedding ?? (await generateEmbedding(query, 'query'))
  // Without a query embedding, each mode falls back to the keyword candidates.
  const findCandidates = async (count: number): Promise<SearchResult> =>
    vector && mode.startsWith('vector')
      ? { hits: await searchVector(vector, count), degraded: false }
      : searchHybrid(query, vector, count)
  if (!mode.endsWith('+rerank')) return findCandidates(limit)

  const candidates = await findCandidates(CANDIDATES)
  const { hits, reranked } = await rerank(query, candidates.hits)
  return { hits: hits.slice(0, limit), degraded: candidates.degraded || !reranked }
}

/** Exact cosine search. The corpus is small, so it needs no vector index. */
export async function searchVector(embedding: number[], limit: number): Promise<KnowledgeHit[]> {
  const sql = getSql()
  return sql<KnowledgeHit[]>`
    SELECT ${hitColumns()}
    FROM knowledge_chunks
    ORDER BY embedding <=> ${JSON.stringify(embedding)}::vector, id
    LIMIT ${limit}
  `
}

/**
 * Postgres full-text search. A chunk matches if it has one or more words of the query.
 * `to_tsvector` stems the words and removes stop words. If no words remain, the query is NULL and matches nothing.
 */
export async function searchKeyword(query: string, limit: number): Promise<KnowledgeHit[]> {
  const sql = getSql()
  return sql<KnowledgeHit[]>`
    WITH q AS (
      SELECT string_agg(quote_literal(lexeme), ' | ')::tsquery AS query
      FROM unnest(to_tsvector('english', ${query}))
    )
    SELECT ${hitColumns()}
    FROM knowledge_chunks, q
    WHERE tsv @@ q.query
    ORDER BY ts_rank_cd(tsv, q.query) DESC, id
    LIMIT ${limit}
  `
}

/** Vector and keyword candidates, merged by rank. Without an embedding, the result is keyword only. */
export async function searchHybrid(query: string, embedding: number[] | null, limit: number): Promise<SearchResult> {
  const [vectorHits, keywordHits] = await Promise.all([
    embedding ? searchVector(embedding, CANDIDATES) : [],
    searchKeyword(query, CANDIDATES),
  ])
  const byId = new Map([...vectorHits, ...keywordHits].map((hit) => [hit.id, hit]))
  const fused = reciprocalRankFusion([vectorHits, keywordHits].map((hits) => hits.map((hit) => hit.id)))
  return { hits: fused.slice(0, limit).map(({ id }) => byId.get(id)!), degraded: !embedding }
}

function hitColumns() {
  return getSql()`id, title, section, source_name AS "sourceName", source_url AS "sourceUrl", content`
}
