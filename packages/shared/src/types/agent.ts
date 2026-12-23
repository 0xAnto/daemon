export interface AgentConfig {
  agentId: string
  userId: string
  name: string
  personality: Record<string, unknown>
  activeSkills: string[]
  currentMode: string
}

export interface AgentInput {
  userId: string
  sessionId: string
  message: string
  skillId?: string
  /** IANA time zone of the user. Default: UTC. */
  timezone?: string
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
  | { type: 'approval_required'; approval: Approval }
  | { type: 'done'; runId: string; usage: { inputTokens: number; outputTokens: number } }
  | { type: 'error'; error: string }

/** A tool call that waits for the user's decision. */
export interface Approval {
  id: string
  sessionId: string
  toolName: string
  summary: string
  status: 'pending' | 'approved' | 'rejected' | 'failed'
  createdAt: string
}

/** A knowledge chunk that a reply can cite as [[id]]. */
export interface Source {
  id: string
  title: string
  section: string
  sourceName: string
  sourceUrl: string
}

/** Extra data stored with an assistant message, so that a reload shows the same reply. */
export interface MessageMetadata {
  runId?: string
  toolCalls?: { id: string; name: string; status: 'done' | 'failed' | 'waiting' }[]
  sources?: Source[]
}

export interface RunStep {
  kind: 'context' | 'llm' | 'tool'
  name: string
  latencyMs: number
  input?: unknown
  output?: unknown
  error?: string
  inputTokens?: number
  outputTokens?: number
  costUsd?: number
}

/** The trace of one chat turn. */
export interface AgentRun {
  id: string
  sessionId: string
  status: 'running' | 'completed' | 'failed' | 'cancelled'
  model: string
  message: string
  steps: RunStep[]
  inputTokens: number
  outputTokens: number
  costUsd: number | null
  latencyMs: number | null
  error: string | null
  createdAt: string
}
