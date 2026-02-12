export interface ProfileFact {
  id: string
  userId: string
  category: string
  key: string
  value: string
  confidence: number
  source: 'user_stated' | 'agent_inferred' | 'integration'
  createdAt: Date
  updatedAt: Date
}

export interface Episode {
  id: string
  userId: string
  skillId: string | null
  type: 'conversation' | 'action' | 'observation' | 'reflection'
  content: string
  summary: string | null
  embedding: number[] | null
  importance: number
  memoryType: 'working' | 'episodic' | 'semantic'
  createdAt: Date
  accessedAt: Date
  metadata: Record<string, unknown>
}

export interface TokenBudget {
  profile: number
  episodic: number
  structured: number
  conversation: number
  system: number
}

export interface AssembledContext {
  profile: ProfileFact[]
  episodic: Episode[]
  structured: { id: string; entityType: string; data: Record<string, unknown>; createdAt: Date }[]
  recentConversation: { role: string; content: string }[]
  systemPromptParts: string[]
}

export interface ContextAssemblyParams {
  userId: string
  skillId: string | null
  query: string
  tokenBudget: TokenBudget
  sessionId: string
}
