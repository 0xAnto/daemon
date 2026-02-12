import type { Sql } from '@daemon/db'
import { estimateTokens } from '@daemon/shared'

export class ConversationStore {
  constructor(private sql: Sql) {}

  async getRecent(userId: string, sessionId: string, limit = 20): Promise<{ role: string; content: string }[]> {
    const rows = await this.sql`
      SELECT role, content
      FROM messages
      WHERE user_id = ${userId} AND session_id = ${sessionId}
      ORDER BY created_at DESC
      LIMIT ${limit}
    `

    return rows.reverse().map((r: any) => ({ role: r.role, content: r.content }))
  }

  async append(userId: string, sessionId: string, role: string, content: string, skillId?: string): Promise<void> {
    const tokenCount = estimateTokens(content)
    await this.sql`
      INSERT INTO messages (user_id, session_id, role, content, skill_id, token_count)
      VALUES (${userId}, ${sessionId}, ${role}, ${content}, ${skillId ?? null}, ${tokenCount})
    `
  }
}
