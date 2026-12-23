import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { MemoryService } from '../services/memory-service/src'
import { embedEpisodes } from '../services/memory-service/src/embed-episodes'
import { createTestSession, createTestUser, testDb } from './fixtures/db'
import { startModelApi } from './fixtures/model-api'

/** A vector whose cosine similarity to `axis(0)` is `similarity`. */
function vector(similarity: number): number[] {
  const v = new Array(1536).fill(0)
  v[0] = similarity
  v[1] = Math.sqrt(1 - similarity ** 2)
  return v
}

// The query is on axis 0. The number at the end of an episode text is its similarity to the query.
const embed = (text: string) => vector(text.endsWith('query') ? 1 : Number(text.match(/[01]\.\d+$/)?.[0] ?? 0))

describe('episodic memory', () => {
  let api: ReturnType<typeof startModelApi>
  let memory: MemoryService
  let userId: string
  let session: string
  beforeAll(async () => {
    api = startModelApi()
    memory = new MemoryService(await testDb())
  })
  beforeEach(async () => {
    api.embedWith(embed)
    userId = await createTestUser()
    session = await createTestSession(userId)
  })
  afterAll(() => api.stop())

  const store = async (content: string, sessionId?: string) =>
    memory.createEpisodeWithEmbedding(userId, content, { sessionId: sessionId ?? (await createTestSession(userId)) })
  const search = async () => (await memory.episodic.search(userId, 'query')).map((e) => e.content)

  test('an episode whose embedding failed does not rank before a related episode', async () => {
    api.embedWith(null)
    await store('no vector')
    api.embedWith(embed)
    await store('related 0.9')
    expect((await search())[0]).toBe('related 0.9')
  })

  test('ignores the vector of another embedding model', async () => {
    await store('old model 0.9')
    await (await testDb())`UPDATE episodes SET embedding_model = 'other/model' WHERE user_id = ${userId}`
    await store('current model 0.8')
    expect(await search()).toEqual(['current model 0.8'])
  })

  test('memory:embed makes episodes without a current vector searchable, and a second run does nothing', async () => {
    const sql = await testDb()
    await store('old model 0.9')
    await sql`UPDATE episodes SET embedding = NULL, embedding_model = 'other/model' WHERE user_id = ${userId}`
    api.embedWith(null)
    await store('failed call 0.8')
    await sql`INSERT INTO episodes (user_id, type, content) SELECT ${userId}, 'conversation', 'more than one batch' FROM generate_series(1, 100)`
    api.embedWith(embed)
    expect(await search()).toEqual([])

    expect(await embedEpisodes()).toBeGreaterThanOrEqual(102)
    expect(await search()).toEqual(['old model 0.9', 'failed call 0.8'])
    expect(await embedEpisodes()).toBe(0)
  })

  test('stores no episode for a deleted chat', async () => {
    await store('private 0.9', crypto.randomUUID())
    expect(await search()).toEqual([])
  })

  test('a long chat keeps its start: a turn is in the history or in the memories, not in both', async () => {
    const turn = async (question: string, answer: string) => {
      await memory.conversation.append(userId, session, 'user', question)
      await memory.conversation.append(userId, session, 'assistant', answer)
      await store(`${question.slice(0, 20)} 0.9`, session)
    }
    // The limit is 6000 tokens, so the history has room for the first answer, but not for the first question.
    await turn(`torn ACL${' '.repeat(16_000)}`, 'Rest.')
    await turn('What next?', 'Squat. '.repeat(1500))

    const { recentConversation, episodic } = await memory.assembleContext({ userId, sessionId: session, query: 'query' })
    expect(recentConversation.map((m) => m.content.slice(0, 10))).toEqual(['What next?', 'Squat. Squ'])
    expect(episodic.map((e) => e.content.slice(0, 8))).toEqual(['torn ACL'])
  })

  test('returns related episodes only, best first', async () => {
    await store('weak 0.5')
    await store('unrelated 0.4')
    await store('strong 0.9')
    expect(await search()).toEqual(['strong 0.9', 'weak 0.5'])
  })

  test('without a query embedding, returns episodes with a real score', async () => {
    await store('unrelated 0.1')
    api.embedWith(null)
    const results = await memory.episodic.search(userId, 'query')
    expect(results.map((e) => e.content)).toEqual(['unrelated 0.1'])
    expect(results[0].relevanceScore).toBeGreaterThan(0)
  })
})
