export type ModelTier = 'fast' | 'standard' | 'powerful'

export type ModelSpec =
  | { tier: ModelTier }
  | { provider: string; model: string }

export interface ChatParams {
  model: ModelSpec
  messages: ChatMessage[]
  tools?: LLMToolDef[]
  maxTokens: number
  temperature?: number
  stream: boolean
  systemPrompt?: string
  signal?: AbortSignal
}

export interface ChatMessage {
  role: 'user' | 'assistant'
  content: string | ContentBlock[]
}

export type ContentBlock =
  | { type: 'text'; text: string }
  | { type: 'tool_use'; id: string; name: string; input: unknown }
  | { type: 'tool_result'; tool_use_id: string; content: string }

export interface LLMToolDef {
  name: string
  description: string
  input_schema: Record<string, unknown>
}

export type ChatChunk =
  | { type: 'text_delta'; text: string }
  | { type: 'tool_use_start'; id: string; name: string }
  | { type: 'tool_use_delta'; partialJson: string }
  | { type: 'tool_use_end' }
  | { type: 'message_stop'; stopReason: 'end_turn' | 'tool_use'; usage: { inputTokens: number; outputTokens: number } }

export interface LLMProvider {
  chat(params: ChatParams): AsyncGenerator<ChatChunk>
}
