import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ndcgAt, pairedBootstrap, percentile, recallAt, reciprocalRankAt } from '../evals/metrics'
import { ingest, search, searchKeyword, searchKnowledge } from '../services/knowledge-service/src'
import { parseDoc } from '../services/knowledge-service/src/chunk'
import { reciprocalRankFusion } from '../services/knowledge-service/src/fuse'
import { testDb } from './fixtures/db'

const doc = (body: string, title = 'Squat') =>
  `---\ntitle: ${title}\ntopic: strength\nsource_name: Doc Source\nsource_url: https://doc.test/a\n---\n\n${body}\n`

describe('parseDoc', () => {
  test('makes one chunk for each section and applies the source override', () => {
    const chunks = parseDoc(
      'squat',
      doc('## Setup & Depth\n\nStand.\n\n### Detail\n\nBend.\n\n## Safety\n<!-- source: Other | https://other.test/b -->\nUse pins.'),
    )
    expect(chunks).toEqual([
      {
        id: 'squat#setup-depth',
        docSlug: 'squat',
        title: 'Squat',
        topic: 'strength',
        section: 'Setup & Depth',
        content: 'Stand.\n\n### Detail\n\nBend.',
        sourceName: 'Doc Source',
        sourceUrl: 'https://doc.test/a',
      },
      {
        id: 'squat#safety',
        docSlug: 'squat',
        title: 'Squat',
        topic: 'strength',
        section: 'Safety',
        content: 'Use pins.',
        sourceName: 'Other',
        sourceUrl: 'https://other.test/b',
      },
    ])
  })

  test('splits a long section between paragraphs and loses no text', () => {
    const paragraphs = ['a', 'b', 'c'].map((letter) => letter.repeat(700))
    const chunks = parseDoc('squat', doc(`## Long\n\n${paragraphs.join('\n\n')}`))
    expect(chunks.map((c) => [c.id, c.content])).toEqual([
      ['squat#long', `${paragraphs[0]}\n\n${paragraphs[1]}`],
      ['squat#long-2', paragraphs[2]],
    ])
  })

  test.each([
    ['no frontmatter', '## A\n\nText', /no frontmatter/],
    ['missing field', doc('## A\n\nText').replace(/topic: .*\n/, ''), /"topic" is missing/],
    ['bad URL', doc('## A\n\nText').replace('https://doc.test/a', 'doc.test'), /invalid source URL/],
    ['bad override', doc('## A\n<!-- source: No link -->\nText'), /section "A" needs/],
    ['text without a section', doc('Lost text.\n\n## A\n\nText'), /before the first/],
    ['duplicate id', doc('## A\n\nText\n\n## a!\n\nText'), /duplicate chunk id "squat#a"/],
  ])('rejects a document with %s', (_name, markdown, message) => {
    expect(() => parseDoc('squat', markdown)).toThrow(message)
  })
})

describe('reciprocalRankFusion', () => {
  test('adds 1 / (k + rank) over the lists', () => {
    const fused = reciprocalRankFusion([['a', 'b', 'c'], ['c', 'a', 'd']])
    expect(fused.map((f) => f.id)).toEqual(['a', 'c', 'b', 'd'])
    // a: 1/61 + 1/62, c: 1/63 + 1/61, b: 1/62, d: 1/63
    ;[0.0325225, 0.0322665, 0.016129, 0.015873].forEach((score, i) => expect(fused[i].score).toBeCloseTo(score, 6))
  })

  test('gives a tie to the earlier list', () => {
    expect(reciprocalRankFusion([['z', 'y'], ['a', 'b']]).map((f) => f.id)).toEqual(['z', 'a', 'y', 'b'])
  })
})

describe('metrics', () => {
  const ranked = ['x', 'b', 'y', 'a', 'z', 'c']
  const relevant = ['a', 'b', 'c']

  test('match hand-computed values', () => {
    expect(recallAt(5, ranked, relevant)).toBeCloseTo(2 / 3)
    expect(reciprocalRankAt(10, ranked, relevant)).toBe(0.5)
    expect(reciprocalRankAt(1, ranked, relevant)).toBe(0)
    // DCG = 1/log2(3) + 2/log2(5) = 1.49228. Ideal = 2 + 1/log2(3) + 1/log2(4) = 3.13093.
    expect(ndcgAt(5, ranked, relevant)).toBeCloseTo(0.47663, 4)
    expect(percentile(50, [40, 10, 30, 20])).toBe(20)
    expect(percentile(95, [40, 10, 30, 20])).toBe(40)
  })

  test('the bootstrap resamples pairs, not each list alone', () => {
    const { diff, low, high } = pairedBootstrap([0.6, 1.1, 0.1], [0.5, 1, 0])
    for (const value of [diff, low, high]) expect(value).toBeCloseTo(0.1)
  })
})

describe('knowledge base', () => {
  const env = { key: process.env.OPENROUTER_API_KEY, url: process.env.OPENROUTER_BASE_URL }
  let server: ReturnType<typeof Bun.serve>
  let dir: string
  let embeddedTexts: string[]
  let apiDown: boolean
  let rankCalls: number
  let rankedIds: string[]

  // The meaning axes: "knee bend" is near "squat", and "slumber" is near "sleep", but they share no word.
  const embed = (text: string) => {
    const vector: number[] = new Array(1536).fill(0)
    vector[0] = /squat|knee bend/i.test(text) ? 1 : 0
    vector[1] = /sleep|slumber/i.test(text) ? 1 : 0
    vector[2] = 0.1
    return vector
  }

  beforeAll(async () => {
    await testDb()
    server = Bun.serve({
      port: 0,
      async fetch(req) {
        const isRanking = new URL(req.url).pathname === '/responses'
        if (isRanking) rankCalls++
        if (apiDown) return new Response('down', { status: 503, headers: { 'Retry-After': '0' } })
        if (isRanking) {
          const text = JSON.stringify({ ids: rankedIds })
          return Response.json({
            status: 'completed',
            output: [{ type: 'message', role: 'assistant', content: [{ type: 'output_text', text, annotations: [] }] }],
          })
        }
        const { input } = (await req.json()) as { input: string[] }
        embeddedTexts.push(...input)
        return Response.json({ data: input.map((text, index) => ({ index, embedding: embed(text) })) })
      },
    })
  })
  afterAll(() => server.stop(true))

  beforeEach(async () => {
    process.env.OPENROUTER_API_KEY = 'test'
    process.env.OPENROUTER_BASE_URL = server.url.origin
    apiDown = false
    rankCalls = 0
    embeddedTexts = []
    dir = await mkdtemp(join(tmpdir(), 'knowledge-'))
    await Bun.write(join(dir, 'squat.md'), doc('## Depth\n\nLower the hips below the knee.\n\n## Load\n\nAdd 2.5 kg each week.'))
    await Bun.write(join(dir, 'sleep.md'), doc('## Duration\n\nMost adults need seven hours.', 'Sleep'))
    await ingest(dir)
  })
  afterEach(async () => {
    restoreEnv('OPENROUTER_API_KEY', env.key)
    restoreEnv('OPENROUTER_BASE_URL', env.url)
    await rm(dir, { recursive: true })
  })

  const storedIds = async () => {
    const sql = await testDb()
    return (await sql`SELECT id FROM knowledge_chunks ORDER BY id`).map((row) => row.id)
  }

  test('ingest embeds only changed chunks and deletes chunks without a source', async () => {
    embeddedTexts = []
    expect(await ingest(dir)).toEqual({ embedded: 0, unchanged: 3, deleted: 0 })
    expect(embeddedTexts).toEqual([])

    await Bun.write(join(dir, 'squat.md'), doc('## Depth\n<!-- source: New | https://new.test -->\nLower the hips below the knee.'))
    expect(await ingest(dir)).toEqual({ embedded: 1, unchanged: 1, deleted: 1 })
    expect(embeddedTexts).toEqual(['Squat > Depth\nLower the hips below the knee.'])
    expect(await storedIds()).toEqual(['sleep#duration', 'squat#depth'])
    expect((await searchKeyword('hips', 5))[0].sourceUrl).toBe('https://new.test')
  })

  test('a failed embedding stops the ingest before it changes the database', async () => {
    await rm(join(dir, 'sleep.md'))
    await Bun.write(join(dir, 'new.md'), doc('## Part\n\nText.'))
    const before = await storedIds()

    apiDown = true
    await expect(ingest(dir)).rejects.toThrow()
    apiDown = false
    delete process.env.OPENROUTER_API_KEY
    await expect(ingest(dir)).rejects.toThrow()

    expect(await storedIds()).toEqual(before)
  })

  test('keyword search matches a natural question that shares only some words', async () => {
    const ids = async (query: string) => (await searchKeyword(query, 5)).map((hit) => hit.id)
    expect(await ids('How many hours should my body rest at night?')).toEqual(['sleep#duration'])
    expect(await ids('what is the')).toEqual([])
    expect(await ids(`hips' & | !( <-> :* \\ "`)).toEqual(['squat#depth'])
  })

  test('hybrid adds chunks that only the vector search finds', async () => {
    const { hits, degraded } = await search('slumber or 2.5 kg', { mode: 'hybrid', limit: 2 })
    expect(degraded).toBe(false)
    expect(hits.map((hit) => hit.id).sort()).toEqual(['sleep#duration', 'squat#load'])
  })

  test('the tool gives keyword results when the query embedding fails', async () => {
    apiDown = true
    const result = await searchKnowledge.execute({ query: 'seven hours' }, { userId: 'u', timezone: 'UTC' })
    expect(result).toEqual({
      degraded: true,
      results: [
        {
          id: 'sleep#duration',
          title: 'Sleep',
          section: 'Duration',
          sourceName: 'Doc Source',
          sourceUrl: 'https://doc.test/a',
          content: 'Most adults need seven hours.',
        },
      ],
    })
  })

  test('the reranker cannot add, repeat, or lose a chunk', async () => {
    const hybrid = await search('squat depth', { mode: 'hybrid', limit: 10 })
    const [first, second, last] = hybrid.hits.map((hit) => hit.id)
    rankedIds = ['made-up#id', last, last]

    const result = await search('squat depth', { mode: 'hybrid+rerank', limit: 10 })
    expect(result.hits.map((hit) => hit.id)).toEqual([last, first, second])
    expect(result.degraded).toBe(false)
  })

  test('hybrid order stays when the reranker fails, without a second try', async () => {
    const embedding = [1, ...new Array(1535).fill(0)]
    const hybrid = await search('squat depth', { mode: 'hybrid', limit: 10, embedding })
    apiDown = true
    const result = await search('squat depth', { mode: 'hybrid+rerank', limit: 10, embedding })
    expect(result).toEqual({ hits: hybrid.hits, degraded: true })
    expect(rankCalls).toBe(1)
  })
})

function restoreEnv(name: string, value: string | undefined) {
  if (value === undefined) delete process.env[name]
  else process.env[name] = value
}
