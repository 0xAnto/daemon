import type { ChatChunk, ChatMessage, ChatParams, LLMProvider } from '../../packages/shared/src'

/** Plays queued model replies, and keeps the input of each call. */
export class MockLLMProvider implements LLMProvider {
  readonly calls: { messages: ChatMessage[]; toolChoice?: string; systemPrompt?: string }[] = []

  constructor(private responses: ChatChunk[][]) {}

  static text(text: string): ChatChunk[] {
    return [
      { type: 'text_delta', text },
      { type: 'message_stop', outputItems: [{ type: 'message', text }], usage: { inputTokens: 10, outputTokens: 5 } },
    ]
  }

  /** `args` is the raw JSON text, so that a test can send invalid JSON. */
  static toolCall(id: string, name: string, args: string): ChatChunk[] {
    return [
      { type: 'tool_use_start', id, name },
      { type: 'tool_use_delta', id, partialJson: args },
      { type: 'tool_use_end', id, name, arguments: args },
      {
        type: 'message_stop',
        outputItems: [
          { type: 'reasoning', id: `rs_${id}`, encrypted_content: `secret-${id}` },
          { type: 'function_call', call_id: id, name, arguments: args },
        ],
        usage: { inputTokens: 10, outputTokens: 5 },
      },
    ]
  }

  async *chat({ messages, toolChoice, systemPrompt }: ChatParams): AsyncGenerator<ChatChunk> {
    this.calls.push(structuredClone({ messages, toolChoice, systemPrompt }))
    const response = this.responses[this.calls.length - 1]
    if (!response) throw new Error(`MockLLMProvider: no reply for call ${this.calls.length}`)
    yield* response
  }
}
