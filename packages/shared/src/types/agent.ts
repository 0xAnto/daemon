import type { ToolResult } from './skill'
import type { AssembledContext } from './memory'

/** Inter-agent message envelope (future NATS use) */
export interface AgentMessage {
  id: string
  from: string
  to: string
  type: 'task' | 'result' | 'error' | 'event'
  correlationId: string
  timestamp: number
  payload: {
    intent?: string
    userMessage?: string
    context?: AssembledContext
    resultText?: string
    toolCalls?: ToolResult[]
  }
}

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
}

export interface AgentOutput {
  text: string
  toolCalls: ToolResult[]
  usage: { inputTokens: number; outputTokens: number }
}

export type StreamChunk =
  | { type: 'text_delta'; text: string }
  | { type: 'tool_call_start'; toolName: string; toolCallId: string }
  | { type: 'tool_call_delta'; toolCallId: string; partialArgs: string }
  | { type: 'tool_call_end'; toolCallId: string }
  | { type: 'tool_result'; toolCallId: string; result: unknown }
  | { type: 'done'; usage: { inputTokens: number; outputTokens: number } }
  | { type: 'error'; error: string }
