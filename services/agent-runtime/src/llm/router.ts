import type { ChatParams, ChatChunk, ModelSpec, ModelTier } from '@daemon/shared'
import { OpenAIProvider } from './provider'

const TIER_MAP: Record<ModelTier, string> = {
  fast: 'gpt-4.1-mini',
  standard: 'gpt-4.1-mini',
  powerful: 'gpt-4.1-mini',
}

export class LLMRouter {
  private provider: OpenAIProvider

  constructor() {
    this.provider = new OpenAIProvider()
  }

  async *chat(params: ChatParams): AsyncGenerator<ChatChunk> {
    const model = this.resolveModel(params.model)
    yield* this.provider.chat({
      ...params,
      model: { provider: 'openai', model },
    })
  }

  private resolveModel(spec: ModelSpec): string {
    if ('provider' in spec) return (spec as { model: string }).model
    return TIER_MAP[spec.tier]
  }
}
