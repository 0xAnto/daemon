import { eq, and, desc } from 'drizzle-orm'
import { messages } from '@daemon/db'
import type { Db } from '@daemon/db'
import { estimateTokens } from '@daemon/shared'

export class ConversationStore {
  constructor(private db: Db) {}

  async getRecent(userId: string, sessionId: string, limit = 20): Promise<{ role: string; content: string }[]> {
    const rows = await this.db
      .select({ role: messages.role, content: messages.content })
      .from(messages)
      .where(and(eq(messages.userId, userId), eq(messages.sessionId, sessionId)))
      .orderBy(desc(messages.createdAt))
      .limit(limit)

    return rows.reverse() // Return in chronological order
  }

  async append(userId: string, sessionId: string, role: string, content: string, skillId?: string): Promise<void> {
    await this.db.insert(messages).values({
      userId,
      sessionId,
      role,
      content,
      skillId: skillId ?? null,
      tokenCount: estimateTokens(content),
    })
  }
}
