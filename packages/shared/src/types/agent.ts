export interface AgentConfig {
  agentId: string
  userId: string
  name: string
  personality: Record<string, unknown>
  activeSkills: string[]
  modelTier: 'fast' | 'standard' | 'powerful'
  currentMode: string
}

export interface AgentInput {
  userId: string
  sessionId: string
  message: string
  skillId?: string
  /** Aborts the run when the client disconnects. */
  signal?: AbortSignal
}

export type UIMutation =
  | { action: 'set_schema'; schema: Record<string, unknown> }
  | { action: 'update_component'; componentId: string; props: Record<string, unknown> }
  | { action: 'remove_component'; componentId: string }
  | { action: 'set_mode'; mode: string }

export type StreamChunk =
  | { type: 'text_delta'; text: string }
  | { type: 'tool_call_start'; toolName: string; toolCallId: string }
  | { type: 'tool_call_delta'; toolCallId: string; partialArgs: string }
  | { type: 'tool_call_end'; toolCallId: string }
  | { type: 'tool_result'; toolCallId: string; result: unknown }
  | { type: 'ui_mutation'; mutation: UIMutation }
  | { type: 'done'; usage: { inputTokens: number; outputTokens: number } }
  | { type: 'error'; error: string }
