import { getSql } from '@daemon/db'
import { EMBEDDING_MODEL, embedBatch } from './embeddings'

const BATCH_SIZE = 100

/** Embeds each episode that has no vector of the current model. Each batch is stored at once, so a new run continues after an error. */
export async function embedEpisodes(): Promise<number> {
  const sql = getSql()
  for (let total = 0; ; ) {
    const rows = await sql<{ id: string; content: string }[]>`
      SELECT id, content FROM episodes
      WHERE embedding_model IS DISTINCT FROM ${EMBEDDING_MODEL}
      LIMIT ${BATCH_SIZE}
    `
    if (rows.length === 0) return total
    const embeddings = await embedBatch(rows.map((row) => row.content), 'document')
    await sql`
      UPDATE episodes SET embedding = new.embedding::vector, embedding_model = ${EMBEDDING_MODEL}
      FROM unnest(${rows.map((row) => row.id)}::uuid[], ${embeddings.map((e) => JSON.stringify(e))}::text[]) AS new(id, embedding)
      WHERE episodes.id = new.id
    `
    total += rows.length
  }
}

if (import.meta.main) {
  try {
    console.log(`Embedded ${await embedEpisodes()} memories.`)
  } catch (err) {
    console.error('The embedding of the memories failed:', err instanceof Error ? err.message : err)
    process.exitCode = 1
  } finally {
    await getSql().end()
  }
}
