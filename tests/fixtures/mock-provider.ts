import type { ChatParams, ChatChunk } from '../../packages/shared/src'

export class MockLLMProvider {
  private responses: ChatChunk[][] = []
  private callIndex = 0

  /** Queue a sequence of chunks to be yielded on the next chat() call */
  addResponse(chunks: ChatChunk[]): void {
    this.responses.push(chunks)
  }

  /** Create a simple text response */
  static textResponse(text: string): ChatChunk[] {
    return [
      { type: 'text_delta', text },
      { type: 'message_stop', stopReason: 'end_turn', usage: { inputTokens: 10, outputTokens: 5 } },
    ]
  }

  /** Create a tool call response */
  static toolCallResponse(id: string, name: string, args: Record<string, unknown>): ChatChunk[] {
    return [
      { type: 'tool_use_start', id, name },
      { type: 'tool_use_delta', partialJson: JSON.stringify(args) },
      { type: 'tool_use_end' },
      { type: 'message_stop', stopReason: 'tool_use', usage: { inputTokens: 10, outputTokens: 5 } },
    ]
  }

  async *chat(_params: ChatParams): AsyncGenerator<ChatChunk> {
    const response = this.responses[this.callIndex]
    if (!response) {
      throw new Error(`MockLLMProvider: no response queued for call index ${this.callIndex}`)
    }
    this.callIndex++
    for (const chunk of response) {
      yield chunk
    }
  }

  get callCount(): number {
    return this.callIndex
  }
}
