import type { Db } from '@daemon/db'
import type { AssembledContext, ContextAssemblyParams, ProfileFact, Episode } from '@daemon/shared'
import { estimateTokens } from '@daemon/shared'
import { ProfileMemoryStore } from './profile'
import { EpisodicMemoryStore } from './episodic'
import { ConversationStore } from './conversation'
import { StructuredDataStore } from './structured'
import { generateEmbedding } from './embeddings'

export class MemoryService {
  public profile: ProfileMemoryStore
  public episodic: EpisodicMemoryStore
  public conversation: ConversationStore
  public structured: StructuredDataStore

  constructor(private db: Db) {
    this.profile = new ProfileMemoryStore(db)
    this.episodic = new EpisodicMemoryStore(db)
    this.conversation = new ConversationStore(db)
    this.structured = new StructuredDataStore(db)
  }

  /** Assemble the full context window for an agent invocation */
  async assembleContext(params: ContextAssemblyParams): Promise<AssembledContext> {
    const { userId, skillId, query, tokenBudget, sessionId } = params

    // Parallel fetches
    const [profileFacts, relevantEpisodes, recentConvo, structuredCtx, trainingPlans] = await Promise.all([
      this.profile.getAll(userId),
      this.episodic.search(userId, query, 5),
      this.conversation.getRecent(userId, sessionId, 10),
      skillId ? this.structured.query(userId, skillId, 'workout', 5) : Promise.resolve([]),
      // Query training plans across all skills so the agent sees all active plans
      Promise.all(
        ['fitness', 'learning'].map(sid => this.structured.query(userId, sid, 'training_plan', 1))
      ).then(results => results.flat()),
    ])

    // Merge training plans into structured context
    const allStructured = [...structuredCtx, ...trainingPlans]

    // Pack profile into budget
    const packedProfile = this.packToTokenBudget(
      profileFacts,
      tokenBudget.profile,
      (f) => `${f.category}/${f.key}: ${f.value}`,
    )

    // Pack episodes into budget
    const packedEpisodes = this.packToTokenBudget(
      relevantEpisodes,
      tokenBudget.episodic,
      (e) => e.content,
    )

    // Pack conversation into budget (take from most recent)
    const packedConvo = this.packConversation(recentConvo, tokenBudget.conversation)

    // Pack structured data into budget
    const packedStructured = this.packToTokenBudget(
      allStructured,
      tokenBudget.structured,
      (s) => JSON.stringify(s.data),
    )

    return {
      profile: packedProfile,
      episodic: packedEpisodes,
      structured: packedStructured,
      recentConversation: packedConvo,
      systemPromptParts: [],
    }
  }

  /** Create an episodic memory with embedding (call async after response) */
  async createEpisodeWithEmbedding(userId: string, content: string, opts?: {
    skillId?: string
    type?: Episode['type']
    importance?: number
  }): Promise<void> {
    const embedding = await generateEmbedding(content)
    await this.episodic.create(userId, {
      skillId: opts?.skillId,
      type: opts?.type ?? 'conversation',
      content,
      importance: opts?.importance ?? 0.5,
      embedding,
    })
  }

  private packToTokenBudget<T>(items: T[], budget: number, toText: (item: T) => string): T[] {
    const result: T[] = []
    let tokens = 0
    for (const item of items) {
      const itemTokens = estimateTokens(toText(item))
      if (tokens + itemTokens > budget) break
      result.push(item)
      tokens += itemTokens
    }
    return result
  }

  private packConversation(messages: { role: string; content: string }[], budget: number): { role: string; content: string }[] {
    // Take from most recent, working backwards
    const result: { role: string; content: string }[] = []
    let tokens = 0
    for (let i = messages.length - 1; i >= 0; i--) {
      const msg = messages[i]
      const msgTokens = estimateTokens(msg.content)
      if (tokens + msgTokens > budget) break
      result.unshift(msg)
      tokens += msgTokens
    }
    return result
  }
}
