/** Compares the retrieval modes on `questions.json`. Run: `bun evals/retrieval.ts`. It makes paid API calls. */
import { mkdir } from 'node:fs/promises'
import { getSql } from '@daemon/db'
import { search, type SearchMode } from '@daemon/knowledge-service'
import { EMBEDDING_MODEL, embedBatch } from '@daemon/memory-service'
import { getModelConfig } from '@daemon/shared'
import { hitAt, mean, ndcgAt, pairedBootstrap, percentile, recallAt, reciprocalRankAt } from './metrics'

interface Question {
  id: string
  question: string
  type: 'paraphrase' | 'keyword' | 'scenario'
  relevant: string[]
}

const MODES: SearchMode[] = ['vector', 'keyword', 'hybrid', 'vector+rerank', 'hybrid+rerank']
const METRICS = {
  'recall@5': (ranked: string[], relevant: string[]) => recallAt(5, ranked, relevant),
  'hit@1': (ranked: string[], relevant: string[]) => hitAt(1, ranked, relevant),
  'MRR@10': (ranked: string[], relevant: string[]) => reciprocalRankAt(10, ranked, relevant),
  'nDCG@5': (ranked: string[], relevant: string[]) => ndcgAt(5, ranked, relevant),
}
type Metric = keyof typeof METRICS
const METRIC_NAMES = Object.keys(METRICS) as Metric[]
const COMPARED: Metric[] = ['MRR@10', 'recall@5']
/** Each mode with its baseline. The last pair shows if keyword candidates help the reranker. */
const COMPARISONS: [SearchMode, SearchMode][] = [
  ['keyword', 'vector'],
  ['hybrid', 'vector'],
  ['vector+rerank', 'vector'],
  ['hybrid+rerank', 'vector'],
  ['hybrid+rerank', 'vector+rerank'],
]

const CONCURRENCY = 24
const LATENCY_QUESTIONS = 12
const RESULTS_DIR = `${import.meta.dir}/results`

interface Ranking {
  question: Question
  mode: SearchMode
  ranked: string[]
  degraded: boolean
  scores: Record<Metric, number>
}

async function loadQuestions(): Promise<Question[]> {
  const questions: Question[] = await Bun.file(`${import.meta.dir}/questions.json`).json()
  if (questions.length === 0) throw new Error('questions.json has no questions')
  const rows = await getSql()<{ id: string }[]>`SELECT id FROM knowledge_chunks`
  const known = new Set(rows.map((row) => row.id))
  const problems = questions.flatMap(({ id, relevant }) =>
    relevant.length === 0
      ? [`${id}: no relevant ids`]
      : relevant.filter((chunkId) => !known.has(chunkId)).map((chunkId) => `${id}: "${chunkId}" is not in the database`),
  )
  if (problems.length > 0) throw new Error(`questions.json does not match the database:\n${problems.join('\n')}`)
  return questions
}

/** Ranks every question in every mode. All modes use the same query embeddings. */
async function rankAll(questions: Question[]): Promise<Ranking[]> {
  const embeddings = await embedBatch(questions.map((q) => q.question), 'query')
  const jobs = questions.flatMap((question, i) => MODES.map((mode) => ({ question, mode, embedding: embeddings[i] })))
  return mapConcurrent(jobs, async ({ question, mode, embedding }) => {
    const { hits, degraded } = await search(question.question, { mode, limit: 10, embedding })
    const ranked = hits.map((hit) => hit.id)
    const scores = Object.fromEntries(
      METRIC_NAMES.map((name) => [name, METRICS[name](ranked, question.relevant)]),
    ) as Ranking['scores']
    return { question, mode, ranked, degraded, scores }
  })
}

/** Times the full `search` call for a sample of questions. The modes run at the same time, each with one call at a time. */
async function measureLatency(questions: Question[]) {
  const count = Math.min(LATENCY_QUESTIONS, questions.length)
  const sample = Array.from({ length: count }, (_, i) => questions[Math.floor((i * questions.length) / count)])
  let degraded = 0

  // The first call also opens connections, so it does not count.
  await search(sample[0].question, { mode: 'hybrid', limit: 5 })
  const byMode = await Promise.all(
    MODES.map(async (mode) => {
      const times: number[] = []
      for (const { question } of sample) {
        const start = performance.now()
        const result = await search(question, { mode, limit: 5 })
        times.push(performance.now() - start)
        if (result.degraded) degraded++
      }
      return { mode, p50Ms: Math.round(percentile(50, times)), p95Ms: Math.round(percentile(95, times)) }
    }),
  )
  return { questions: count, degraded, byMode }
}

async function mapConcurrent<T, R>(items: T[], fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length)
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const i = next++
      results[i] = await fn(items[i])
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker))
  return results
}

function summarize(rankings: Ranking[]) {
  return MODES.map((mode) => {
    const own = rankings.filter((r) => r.mode === mode)
    const scores = Object.fromEntries(METRIC_NAMES.map((name) => [name, mean(own.map((r) => r.scores[name]))]))
    return { mode, scores: scores as Record<Metric, number> }
  })
}

function compare(rankings: Ranking[]) {
  // `rankAll` keeps the question order in each mode, so scores with the same index are a pair.
  const scoresOf = (mode: SearchMode, metric: Metric) =>
    rankings.filter((r) => r.mode === mode).map((r) => r.scores[metric])
  return COMPARISONS.flatMap(([mode, baseline]) =>
    COMPARED.map((metric) => ({
      mode,
      baseline,
      metric,
      ...pairedBootstrap(scoresOf(mode, metric), scoresOf(baseline, metric)),
    })),
  )
}

function table(header: string[], rows: (string | number)[][]): string {
  return [header, header.map(() => '---'), ...rows].map((cells) => `| ${cells.join(' | ')} |`).join('\n')
}

function scoreTable(summary: ReturnType<typeof summarize>): string {
  return table(
    ['Mode', ...METRIC_NAMES.map((name) => `${name} (higher is better)`)],
    summary.map(({ mode, scores }) => [mode, ...METRIC_NAMES.map((name) => scores[name].toFixed(3))]),
  )
}

async function main() {
  const questions = await loadQuestions()
  const rankings = await rankAll(questions)
  const latency = await measureLatency(questions)

  const types = [...new Set(questions.map((q) => q.type))]
  const [{ count: chunks }] = await getSql()<{ count: number }[]>`SELECT count(*)::int AS count FROM knowledge_chunks`
  const report = {
    createdAt: new Date().toISOString(),
    embeddingModel: EMBEDDING_MODEL,
    reranker: getModelConfig().model,
    chunks,
    questions: questions.length,
    degradedRankings: rankings.filter((r) => r.degraded).length,
    overall: summarize(rankings),
    byType: types.map((type) => {
      const own = rankings.filter((r) => r.question.type === type)
      return { type, questions: own.length / MODES.length, summary: summarize(own) }
    }),
    differences: compare(rankings),
    latency,
    rankings: rankings.map(({ question, ...rest }) => ({ questionId: question.id, ...rest })),
  }

  const signed = (n: number) => (n >= 0 ? '+' : '') + n.toFixed(3)
  const markdown = `# Retrieval evaluation

${report.createdAt.slice(0, 10)}. ${questions.length} questions, ${chunks} chunks. Embeddings: \`${EMBEDDING_MODEL}\`. Reranker: \`${report.reranker}\`, without reasoning.

Calls that used a fallback: ${report.degradedRankings} of ${rankings.length} in ranking, ${latency.degraded} of ${latency.questions * MODES.length} in the latency test. A reranker fallback keeps the order of its candidates.

## Overall

${scoreTable(report.overall)}

nDCG@5 uses gain 2 for the best chunk of a question and gain 1 for each other relevant chunk.

## Differences between modes

Mean difference for each question, with a 95% paired bootstrap interval (10,000 samples, fixed seed). If the interval contains 0, the data does not show a difference. The last two rows show if keyword candidates help the reranker.

${table(
  ['Mode', 'Baseline', 'Metric', 'Difference (higher is better)', '95% interval'],
  report.differences.map((d) => [d.mode, d.baseline, d.metric, signed(d.diff), `${signed(d.low)} to ${signed(d.high)}`]),
)}

## By question type

${report.byType.map((t) => `### ${t.type} (${t.questions} questions)\n\n${scoreTable(t.summary)}`).join('\n\n')}

## Latency

Time of one full \`search\` call: query embedding API call (not for keyword), database queries, and reranker API call (only for the rerank modes). ${latency.questions} questions for each mode, after one warm-up call. The ${MODES.length} modes run at the same time, each with one call at a time. With a sample this small, p95 is almost the maximum.

${table(
  ['Mode', 'p50 ms (lower is better)', 'p95 ms (lower is better)'],
  latency.byMode.map((l) => [l.mode, l.p50Ms, l.p95Ms]),
)}
`

  await mkdir(RESULTS_DIR, { recursive: true })
  await Bun.write(`${RESULTS_DIR}/retrieval.json`, JSON.stringify(report, null, 2) + '\n')
  await Bun.write(`${RESULTS_DIR}/retrieval.md`, markdown)
  console.log(markdown)
}

try {
  await main()
} catch (err) {
  console.error('Evaluation failed:', err instanceof Error ? err.message : err)
  process.exitCode = 1
} finally {
  await getSql().end()
}
