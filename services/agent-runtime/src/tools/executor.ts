import type { ToolDefinition, ToolContext, ToolResult } from '@daemon/shared'
import { ToolRegistry } from './registry'

const TOOL_TIMEOUT = 10_000 // 10 seconds

export class ToolExecutor {
  constructor(private registry: ToolRegistry) {}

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

    try {
      const result = await Promise.race([
        tool.execute(params, ctx),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error('Tool execution timed out')), TOOL_TIMEOUT),
        ),
      ])

      return { toolCallId, toolName, result }
    } catch (err) {
      return {
        toolCallId,
        toolName,
        result: null,
        error: err instanceof Error ? err.message : 'Tool execution failed',
      }
    }
  }
}
