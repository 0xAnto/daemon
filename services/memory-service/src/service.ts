import type { Sql } from '@daemon/db'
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

  constructor(private sql: Sql) {
    this.profile = new ProfileMemoryStore(sql)
    this.episodic = new EpisodicMemoryStore(sql)
    this.conversation = new ConversationStore(sql)
    this.structured = new StructuredDataStore(sql)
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
      this.structured.query(userId, 'fitness', 'training_plan', 1),
    ])

    const allStructured = [...structuredCtx, ...trainingPlans]

    const packedProfile = this.packToTokenBudget(
      profileFacts,
      tokenBudget.profile,
      (f) => `${f.category}/${f.key}: ${f.value}`,
    )

    const packedEpisodes = this.packToTokenBudget(
      relevantEpisodes,
      tokenBudget.episodic,
      (e) => e.content,
    )

    const packedConvo = this.packConversation(recentConvo, tokenBudget.conversation)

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
      memoryType: 'working',
    })
  }

  // Pack items until the budget is spent. Skips an oversized item rather than
  // truncating everything after it (order isn't priority here, unlike conversation).
  private packToTokenBudget<T>(items: T[], budget: number, toText: (item: T) => string): T[] {
    const result: T[] = []
    let tokens = 0
    for (const item of items) {
      const itemTokens = estimateTokens(toText(item))
      if (tokens + itemTokens > budget) continue
      result.push(item)
      tokens += itemTokens
    }
    return result
  }

  private packConversation(messages: { role: string; content: string }[], budget: number): { role: string; content: string }[] {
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
