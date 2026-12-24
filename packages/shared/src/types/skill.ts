export interface ToolDefinition {
  name: string
  description: string
  parameters: Record<string, unknown> // JSON Schema
  skillId: string
  /**
   * Returns a one-sentence summary when this call needs the user's approval, or null when it can run.
   * The runtime stores the call and runs it only after the user approves it.
   */
  requiresApproval?: (params: unknown, ctx: ToolContext) => Promise<string | null>
  execute: (params: unknown, ctx: ToolContext) => Promise<unknown>
}

export interface ToolContext {
  userId: string
  /** IANA time zone of the user, for example "Europe/Berlin". */
  timezone: string
}

export interface ToolResult {
  toolCallId: string
  toolName: string
  result: unknown
  error?: string
}

export interface SkillManifest {
  id: string
  name: string
  version: string
  description: string
  icon: string

  personality: {
    role: string
    tone: string
    instructions: string
  }

  tools: ToolDefinition[]

  memorySchema: {
    entityTypes: { name: string; schema: Record<string, unknown> }[]
    profileKeys?: string[]
  }

  permissions: string[]

  /** Live skill data for the system prompt, as Markdown. The runtime adds it on every turn. */
  buildContext?: (ctx: ToolContext) => Promise<string>
}
