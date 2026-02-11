export interface ToolDefinition {
  name: string
  description: string
  parameters: Record<string, unknown> // JSON Schema
  skillId: string
  riskLevel: 'safe' | 'moderate' | 'dangerous'
  execute: (params: unknown, ctx: ToolContext) => Promise<unknown>
}

export interface ToolContext {
  userId: string
  db: unknown // scoped DB client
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
    modelTier: 'fast' | 'standard' | 'powerful'
  }

  tools: ToolDefinition[]

  memorySchema: {
    entityTypes: { name: string; schema: Record<string, unknown> }[]
    profileKeys?: string[]
  }

  permissions: string[]
}
