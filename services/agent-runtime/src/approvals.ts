import { getSql, withSession } from '@daemon/db'
import type { Approval, ToolContext } from '@daemon/shared'
import { KeyedLock } from './lock'
import { toolError, type ToolExecutor } from './tools/executor'

const userLock = new KeyedLock()

/** Stores a tool call that waits for the user. It replaces an older pending call with the same arguments. */
export async function createApproval(
  ctx: ToolContext,
  call: { sessionId: string; toolName: string; args: unknown; summary: string },
): Promise<Approval> {
  const approval = await withSession(getSql(), ctx.userId, call.sessionId, async (sql) => {
    await sql`
      UPDATE approvals SET status = 'rejected', resolved_at = now()
      WHERE user_id = ${ctx.userId} AND session_id = ${call.sessionId}
        AND tool_name = ${call.toolName} AND args = ${sql.json(call.args as Record<string, any>)} AND status = 'pending'
    `
    const [row] = await sql`
      INSERT INTO approvals (user_id, session_id, tool_name, args, summary, timezone)
      VALUES (${ctx.userId}, ${call.sessionId}, ${call.toolName}, ${sql.json(call.args as Record<string, any>)}, ${call.summary}, ${ctx.timezone})
      RETURNING *
    `
    return toApproval(row)
  })
  if (!approval) throw new Error('This chat was deleted.')
  return approval
}

export async function listPendingApprovals(userId: string, sessionId: string): Promise<Approval[]> {
  const rows = await getSql()`
    SELECT * FROM approvals
    WHERE user_id = ${userId} AND session_id = ${sessionId} AND status = 'pending'
    ORDER BY created_at
  `
  return rows.map(toApproval)
}

/** Resolves a pending approval and, if the user approved it, runs the tool. Null if the approval is not pending. */
export async function resolveApproval(
  executor: ToolExecutor,
  userId: string,
  id: string,
  decision: 'approve' | 'reject',
): Promise<{ approval: Approval; message: string } | null> {
  // Two calls in parallel would both pass the check of the summary, although the first one changes the data.
  const release = await userLock.acquire(userId)
  try {
    const sql = getSql()
    // Only one of two parallel requests gets the row, so the tool runs at most once.
    const [row] = await sql`
      UPDATE approvals SET status = ${decision === 'approve' ? 'approved' : 'rejected'}, resolved_at = now()
      WHERE id = ${id} AND user_id = ${userId} AND status = 'pending'
      RETURNING *
    `
    if (!row) return null
    const approval = toApproval(row)
    if (decision === 'reject') return { approval, message: `Rejected, nothing changed: ${approval.summary}` }

    // The data can change after the request. The user approved the summary, so the call must still mean the same.
    const ctx = { userId, timezone: row.timezone }
    const summary = await executor.approvalSummary(row.tool_name, row.args, ctx).catch(() => null)
    const result =
      summary === approval.summary
        ? await executor.execute(row.tool_name, id, row.args, ctx)
        : { toolCallId: id, toolName: row.tool_name, result: null, error: 'Your data changed after this request, so nothing ran. Ask the coach again.' }
    const error = toolError(result)
    if (error) {
      await sql`UPDATE approvals SET status = 'failed' WHERE id = ${id}`
      return {
        approval: { ...approval, status: 'failed' },
        message: `You approved this action, but it failed: ${approval.summary} ${error}`,
      }
    }
    const outcome = (result.result as { message?: unknown } | null)?.message
    return { approval, message: `Approved. ${typeof outcome === 'string' ? outcome : approval.summary}` }
  } finally {
    release()
  }
}

function toApproval(r: Record<string, any>): Approval {
  return {
    id: r.id,
    sessionId: r.session_id,
    toolName: r.tool_name,
    summary: r.summary,
    status: r.status,
    createdAt: r.created_at.toISOString(),
  }
}
