import type { AssembledContext, AgentConfig, TokenBudget } from '@daemon/shared'
import { MemoryService } from '@daemon/memory-service'

const DEFAULT_BUDGET: TokenBudget = {
  profile: 500,
  episodic: 1000,
  structured: 1500,
  conversation: 800,  // ~4-6 recent messages — keeps token usage efficient
  system: 1500,
}

export class ContextAssembler {
  constructor(private memory: MemoryService) {}

  async assemble(params: {
    userId: string
    sessionId: string
    skillId: string | null
    userMessage: string
    tokenBudget?: Partial<TokenBudget>
  }): Promise<AssembledContext> {
    const budget = { ...DEFAULT_BUDGET, ...params.tokenBudget }

    return this.memory.assembleContext({
      userId: params.userId,
      skillId: params.skillId,
      query: params.userMessage,
      tokenBudget: budget,
      sessionId: params.sessionId,
    })
  }
}
