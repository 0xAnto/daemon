import type { ToolContext, ToolResult } from '@daemon/shared'
import { ToolRegistry } from './registry'
import { validateArgs } from './validate'

const TOOL_TIMEOUT = 10_000 // 10 seconds

export class ToolExecutor {
  constructor(private registry: ToolRegistry) {}

  /**
   * The summary for the approval card, or null if the call does not wait for the user.
   * An invalid call also gives null: `execute` then returns its error and does not run the tool.
   */
  async approvalSummary(toolName: string, params: unknown, ctx: ToolContext): Promise<string | null> {
    const tool = this.registry.getTool(toolName)
    if (!tool?.requiresApproval || validateArgs(tool.parameters, params)) return null
    return withTimeout(tool.requiresApproval(params, ctx))
  }

  async execute(
    toolName: string,
    toolCallId: string,
    params: unknown,
    ctx: ToolContext,
  ): Promise<ToolResult> {
    const tool = this.registry.getTool(toolName)
    if (!tool) {
      return {
        toolCallId,
        toolName,
        result: null,
        error: `Unknown tool: ${toolName}`,
      }
    }

    // Enforce the tool's declared parameter schema before running it.
    const validationError = validateArgs(tool.parameters, params)
    if (validationError) {
      return { toolCallId, toolName, result: null, error: validationError }
    }

    try {
      return { toolCallId, toolName, result: await withTimeout(tool.execute(params, ctx)) }
    } catch (err) {
      return {
        toolCallId,
        toolName,
        result: null,
        error: failureMessage(err),
      }
    }
  }
}

/** The text for the model, which can repeat it to the user. A database error has internal details, so only the log gets it. */
export function failureMessage(err: unknown): string {
  console.error('Tool failed:', err)
  if (!(err instanceof Error) || err.name === 'PostgresError') return 'An internal error stopped the tool.'
  return err.message
}

/** The error text of a failed call, or undefined. A result with `success: false` is also a failure. */
export function toolError({ error, result }: ToolResult): string | undefined {
  if (error) return error
  const r = result as { success?: unknown; message?: unknown } | null | undefined
  if (r?.success !== false) return undefined
  return typeof r.message === 'string' ? r.message : 'The tool failed.'
}

async function withTimeout<T>(work: Promise<T>): Promise<T> {
  let timer: Timer | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Tool execution timed out')), TOOL_TIMEOUT)
  })
  try {
    return await Promise.race([work, timeout])
  } finally {
    clearTimeout(timer)
  }
}
