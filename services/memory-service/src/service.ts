import { withSession, type Sql } from '@daemon/db'
import type { AssembledContext, Episode } from '@daemon/shared'
import { estimateTokens } from '@daemon/shared'
import { ProfileMemoryStore } from './profile'
import { EpisodicMemoryStore } from './episodic'
import { ConversationStore } from './conversation'
import { StructuredDataStore } from './structured'
import { generateEmbedding } from './embeddings'

const TOKEN_BUDGET = { profile: 500, episodic: 1000, conversation: 6000 }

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

  /** The memory for one chat turn, with a token budget for each group. */
  async assembleContext({ userId, sessionId, query }: {
    userId: string
    sessionId: string
    query: string
  }): Promise<AssembledContext> {
    const recentConversation = this.packConversation(
      await this.conversation.getRecent(userId, sessionId, 40),
      TOKEN_BUDGET.conversation,
    )
    const oldest = recentConversation[0]
    const [profile, episodes] = await Promise.all([
      this.profile.getAll(userId),
      this.episodic.search(userId, query, { limit: 5, current: oldest && { sessionId, windowStart: oldest.createdAt } }),
    ])

    return {
      profile: this.packToTokenBudget(profile, TOKEN_BUDGET.profile, (f) => `${f.category}/${f.key}: ${f.value}`),
      episodic: this.packToTokenBudget(episodes, TOKEN_BUDGET.episodic, (e) => e.content),
      recentConversation,
    }
  }

  /** Create an episodic memory with embedding (call async after response). Stores nothing if the session was deleted. */
  async createEpisodeWithEmbedding(userId: string, content: string, opts: {
    sessionId: string
    skillId?: string
    type?: Episode['type']
    importance?: number
  }): Promise<void> {
    const embedding = await generateEmbedding(content, 'document')
    await withSession(this.sql, userId, opts.sessionId, (tx) =>
      new EpisodicMemoryStore(tx).create(userId, {
        skillId: opts.skillId,
        type: opts.type ?? 'conversation',
        content,
        importance: opts.importance,
        embedding,
        metadata: { session_id: opts.sessionId },
      }),
    )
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

  /** The newest messages that fit. */
  private packConversation<T extends { role: string; content: string }>(messages: T[], budget: number): T[] {
    const result: T[] = []
    let tokens = 0
    for (let i = messages.length - 1; i >= 0; i--) {
      const msg = messages[i]
      const msgTokens = estimateTokens(msg.content)
      if (tokens + msgTokens > budget) break
      result.unshift(msg)
      tokens += msgTokens
    }
    // The episode of a turn has both of its messages, so do not keep only the reply.
    const firstUser = result.findIndex((msg) => msg.role === 'user')
    return firstUser > 0 ? result.slice(firstUser) : result
  }
}
