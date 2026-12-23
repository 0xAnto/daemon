import { getSql, withSession } from '@daemon/db'
import type { AgentRun, RunStep } from '@daemon/shared'

const MAX_STEP_CHARS = 4000

/** A value for a trace step. A long value becomes the first part of its text. */
export function clip(value: unknown, max = MAX_STEP_CHARS): unknown {
  const text = typeof value === 'string' ? value : JSON.stringify(value)
  if (text === undefined || text.length <= max) return value
  return `${text.slice(0, max)}… (${text.length - max} more characters)`
}

/** A copy that JSONB accepts. JSONB refuses a NUL character and half of a surrogate pair, for example a cut emoji. */
function storable(step: RunStep): Record<string, any> {
  return JSON.parse(JSON.stringify(step), (_, value) =>
    typeof value === 'string' ? value.toWellFormed().replaceAll('\0', '') : value,
  )
}

/** Collects the trace of one chat turn. A database error here must not break the reply, so the methods only log it. */
export class RunTrace {
  readonly id = crypto.randomUUID()
  readonly usage = { inputTokens: 0, outputTokens: 0 }
  /** Null until a model call reports a price. */
  private costUsd: number | null = null
  private steps: RunStep[] = []
  private startedAt = performance.now()

  constructor(private model: string) {}

  async start(userId: string, sessionId: string, message: string): Promise<void> {
    try {
      await withSession(getSql(), userId, sessionId, (tx) => tx`
        INSERT INTO agent_runs (id, user_id, session_id, model, message)
        VALUES (${this.id}, ${userId}, ${sessionId}, ${this.model}, ${message})
      `)
    } catch (err) {
      console.error('Failed to create the run trace:', err)
    }
  }

  /** Adds a step that began at `since` (a `performance.now()` value). */
  add(since: number, step: Omit<RunStep, 'latencyMs'>): void {
    this.steps.push({ ...step, latencyMs: Math.round(performance.now() - since) })
    this.usage.inputTokens += step.inputTokens ?? 0
    this.usage.outputTokens += step.outputTokens ?? 0
    if (step.costUsd !== undefined) this.costUsd = (this.costUsd ?? 0) + step.costUsd
  }

  async finish(status: Exclude<AgentRun['status'], 'running'>, error: string | null): Promise<void> {
    const sql = getSql()
    const { inputTokens, outputTokens } = this.usage
    try {
      await sql`
        UPDATE agent_runs SET
          status = ${status},
          steps = ${sql.json(this.steps.map(storable))},
          input_tokens = ${inputTokens},
          output_tokens = ${outputTokens},
          cost_usd = ${this.costUsd},
          latency_ms = ${Math.round(performance.now() - this.startedAt)},
          error = ${error}
        WHERE id = ${this.id}
      `
    } catch (err) {
      console.error('Failed to save the run trace:', err)
    }
  }
}

/** Newest first, without the steps. */
export async function listRuns(userId: string, limit: number): Promise<AgentRun[]> {
  const rows = await getSql()`
    SELECT id, session_id, status, model, message, input_tokens, output_tokens, cost_usd, latency_ms, error, created_at
    FROM agent_runs
    WHERE user_id = ${userId}
    ORDER BY created_at DESC
    LIMIT ${limit}
  `
  return rows.map(toRun)
}

export async function getRun(userId: string, id: string): Promise<AgentRun | null> {
  const [row] = await getSql()`SELECT * FROM agent_runs WHERE id = ${id} AND user_id = ${userId}`
  return row ? toRun(row) : null
}

/** Closes the runs that a stopped server left open. Call it before the server accepts requests. */
export async function failStaleRuns(): Promise<void> {
  await getSql()`
    UPDATE agent_runs SET status = 'failed', error = 'The server stopped during this run.'
    WHERE status = 'running'
  `
}

function toRun(r: Record<string, any>): AgentRun {
  return {
    id: r.id,
    sessionId: r.session_id,
    status: r.status,
    model: r.model,
    message: r.message,
    steps: r.steps ?? [],
    inputTokens: r.input_tokens,
    outputTokens: r.output_tokens,
    costUsd: r.cost_usd,
    latencyMs: r.latency_ms,
    error: r.error,
    createdAt: r.created_at.toISOString(),
  }
}
