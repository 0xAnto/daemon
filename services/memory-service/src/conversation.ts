import { withSession, type Sql } from '@daemon/db'
import { estimateTokens, type MessageMetadata } from '@daemon/shared'

type Role = 'user' | 'assistant'

export class ConversationStore {
  constructor(private sql: Sql) {}

  async getRecent(userId: string, sessionId: string, limit = 20): Promise<{ role: Role; content: string; createdAt: Date }[]> {
    const rows = await this.sql`
      SELECT role, content, created_at
      FROM messages
      WHERE user_id = ${userId} AND session_id = ${sessionId}
      ORDER BY created_at DESC
      LIMIT ${limit}
    `

    return rows.reverse().map((r) => ({ role: r.role, content: r.content, createdAt: r.created_at }))
  }

  /** Stores nothing if the session was deleted. */
  async append(userId: string, sessionId: string, role: Role, content: string, metadata: MessageMetadata = {}): Promise<void> {
    await withSession(this.sql, userId, sessionId, (tx) => tx`
      INSERT INTO messages (user_id, session_id, role, content, token_count, metadata)
      VALUES (${userId}, ${sessionId}, ${role}, ${content}, ${estimateTokens(content)}, ${tx.json(metadata as Record<string, any>)})
    `)
  }
}
