import { createEmbeddings } from '@daemon/shared'

/** Vectors of two models are not comparable. After a change, run `kb:ingest` and `memory:embed`, and check `MIN_SIMILARITY`. */
export const EMBEDDING_MODEL = 'qwen/qwen3-embedding-8b'
const DIMENSIONS = 1536

// The model expects a task description before a query, but not before a document.
const QUERY_PREFIX = 'Instruct: Given a fitness question, retrieve passages that answer the question\nQuery:'
// A chat turn and a tool call wait for the query embedding.
const QUERY_TIMEOUT_MS = 4_500

export type EmbeddingKind = 'query' | 'document'

/** Embeds all texts in one request, in order. Throws on an error. */
export async function embedBatch(texts: string[], kind: EmbeddingKind, signal?: AbortSignal): Promise<number[][]> {
  if (texts.length === 0) return []
  const prefix = kind === 'query' ? QUERY_PREFIX : ''
  const input = texts.map((text) => prefix + text.slice(0, 8000))
  return createEmbeddings({ model: EMBEDDING_MODEL, input, dimensions: DIMENSIONS }, { signal })
}

/**
 * Returns null when the API key is missing, the call fails, or a query takes too long.
 * The caller then works without a vector.
 */
export async function generateEmbedding(text: string, kind: EmbeddingKind): Promise<number[] | null> {
  if (!process.env.OPENROUTER_API_KEY) return null
  try {
    const signal = kind === 'query' ? AbortSignal.timeout(QUERY_TIMEOUT_MS) : undefined
    const [embedding] = await embedBatch([text], kind, signal)
    return embedding ?? null
  } catch (err) {
    console.error('Embedding failed:', err instanceof Error ? err.message : err)
    return null
  }
}
