import { readdir } from 'node:fs/promises'
import { basename, join, resolve } from 'node:path'
import { getSql, type Sql } from '@daemon/db'
import { EMBEDDING_MODEL, embedBatch } from '@daemon/memory-service'
import { parseDoc, type Chunk } from './chunk'

const DOCS_DIR = resolve(import.meta.dir, '../../../knowledge/docs')
const EMBED_BATCH_SIZE = 100

export interface IngestResult {
  embedded: number
  unchanged: number
  deleted: number
}

/** Makes `knowledge_chunks` match the Markdown files in `docsDir`. Embeds only new and changed chunks. */
export async function ingest(docsDir = DOCS_DIR): Promise<IngestResult> {
  const sql = getSql()
  const chunks = await readChunks(docsDir)

  const rows = await sql<{ id: string; content_hash: string }[]>`SELECT id, content_hash FROM knowledge_chunks`
  const stored = new Map(rows.map((row) => [row.id, row.content_hash]))
  const changed = chunks.filter((chunk) => stored.get(chunk.id) !== hashChunk(chunk))

  // Embed before the transaction starts, so that a failure or a slow API does not hold locks.
  const embeddings: number[][] = []
  for (let i = 0; i < changed.length; i += EMBED_BATCH_SIZE) {
    embeddings.push(...(await embedBatch(changed.slice(i, i + EMBED_BATCH_SIZE).map(embeddingText), 'document')))
  }

  const deleted = await sql.begin(async (transaction) => {
    // The type of the transaction object has no call signature, but the object is a normal client.
    const tx = transaction as unknown as Sql
    for (const [i, chunk] of changed.entries()) {
      const row = {
        id: chunk.id,
        doc_slug: chunk.docSlug,
        title: chunk.title,
        section: chunk.section,
        topic: chunk.topic,
        content: chunk.content,
        source_name: chunk.sourceName,
        source_url: chunk.sourceUrl,
        content_hash: hashChunk(chunk),
        embedding: JSON.stringify(embeddings[i]),
      }
      await tx`
        INSERT INTO knowledge_chunks ${tx(row)}
        ON CONFLICT (id) DO UPDATE SET ${tx(row)}
      `
    }
    const gone = await tx`DELETE FROM knowledge_chunks WHERE id <> ALL(${chunks.map((chunk) => chunk.id)})`
    return gone.count
  })

  return { embedded: changed.length, unchanged: chunks.length - changed.length, deleted }
}

async function readChunks(docsDir: string): Promise<Chunk[]> {
  const files = (await readdir(docsDir)).filter((name) => name.endsWith('.md')).sort()
  // Without this check, a wrong path deletes the full knowledge base.
  if (files.length === 0) throw new Error(`No .md files in ${docsDir}`)
  const docs = await Promise.all(
    files.map(async (name) => parseDoc(basename(name, '.md'), await Bun.file(join(docsDir, name)).text())),
  )
  return docs.flat()
}

function embeddingText(chunk: Chunk): string {
  return `${chunk.title} > ${chunk.section}\n${chunk.content}`
}

function hashChunk(chunk: Chunk): string {
  const fields = [
    EMBEDDING_MODEL,
    chunk.id,
    chunk.docSlug,
    chunk.title,
    chunk.section,
    chunk.topic,
    chunk.content,
    chunk.sourceName,
    chunk.sourceUrl,
  ]
  return new Bun.CryptoHasher('sha256').update(JSON.stringify(fields)).digest('hex')
}

if (import.meta.main) {
  try {
    const { embedded, unchanged, deleted } = await ingest(process.argv[2])
    console.log(`Ingest complete: ${embedded} embedded, ${unchanged} unchanged, ${deleted} deleted.`)
  } catch (err) {
    console.error('Ingest failed:', err instanceof Error ? err.message : err)
    process.exitCode = 1
  } finally {
    await getSql().end()
  }
}
