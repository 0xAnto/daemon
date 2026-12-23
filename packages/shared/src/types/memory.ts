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

export interface AssembledContext {
  profile: ProfileFact[]
  episodic: Episode[]
  recentConversation: { role: 'user' | 'assistant'; content: string }[]
}
