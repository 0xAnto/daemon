import type { ChatParams, ChatChunk } from '@daemon/shared'
import { OpenAIProvider } from './provider'

export class LLMRouter {
  private provider: OpenAIProvider

  constructor() {
    this.provider = new OpenAIProvider()
  }

  async *chat(params: ChatParams): AsyncGenerator<ChatChunk> {
    yield* this.provider.chat(params)
  }
}
