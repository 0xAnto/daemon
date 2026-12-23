export interface ChatParams {
  messages: ChatMessage[]
  tools?: LLMToolDef[]
  /** 'none' makes the model answer in text. The tools stay in the request, so that the prompt cache stays valid. */
  toolChoice?: 'auto' | 'none'
  systemPrompt?: string
  signal?: AbortSignal
}

export type ChatMessage =
  | { role: 'user' | 'assistant'; content: string }
  /** The raw output items of a model call. Send them back unchanged and in order. */
  | { role: 'output'; items: unknown[] }
  | { role: 'tool'; toolCallId: string; content: string }

export interface LLMToolDef {
  name: string
  description: string
  input_schema: Record<string, unknown>
}

export type ChatChunk =
  | { type: 'text_delta'; text: string }
  | { type: 'tool_use_start'; id: string; name: string }
  | { type: 'tool_use_delta'; id: string; partialJson: string }
  | { type: 'tool_use_end'; id: string; name: string; arguments: string }
  | { type: 'message_stop'; outputItems: unknown[]; usage: ModelUsage }

export interface ModelUsage {
  inputTokens: number
  outputTokens: number
  /** The price that the API reports, if it reports one. */
  costUsd?: number
}

/** Throws when the model call fails, so a normal end always has a `message_stop`. */
export interface LLMProvider {
  chat(params: ChatParams): AsyncGenerator<ChatChunk>
}
