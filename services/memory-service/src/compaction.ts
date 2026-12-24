import type { Sql } from '@daemon/db'
import { EpisodicMemoryStore } from './episodic'
import { ProfileMemoryStore } from './profile'
import { generateEmbedding } from './embeddings'
import { generateJson, getModelConfig, type Episode } from '@daemon/shared'

interface CompactionResult {
  summary: string
  profileFacts: { category: string; key: string; value: string }[]
}

const COMPACTION_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    profileFacts: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          category: {
            type: 'string',
            enum: ['preferences', 'health', 'fitness', 'work', 'relationships', 'goals', 'habits', 'personal_info'],
          },
          key: { type: 'string' },
          value: { type: 'string' },
        },
        required: ['category', 'key', 'value'],
        additionalProperties: false,
      },
    },
  },
  required: ['summary', 'profileFacts'],
  additionalProperties: false,
}

export class MemoryCompactionService {
  private episodic: EpisodicMemoryStore
  private profile: ProfileMemoryStore

  constructor(private sql: Sql) {
    this.episodic = new EpisodicMemoryStore(sql)
    this.profile = new ProfileMemoryStore(sql)
  }

  async runCompaction(): Promise<void> {
    const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000) // 24 hours ago

    // Find all users with stale working episodes
    const users = await this.sql`
      SELECT DISTINCT user_id FROM episodes
      WHERE memory_type = 'working' AND created_at < ${cutoff}
    `

    for (const { user_id: userId } of users) {
      try {
        await this.compactUser(userId, cutoff)
      } catch (err) {
        console.error(`Compaction failed for user ${userId}:`, err)
      }
    }
  }

  private async compactUser(userId: string, cutoff: Date): Promise<void> {
    const staleEpisodes = await this.episodic.getStaleWorking(userId, cutoff)
    if (staleEpisodes.length === 0) return

    // Group by date
    const byDate = new Map<string, Episode[]>()
    for (const ep of staleEpisodes) {
      const dateKey = new Date(ep.createdAt).toISOString().slice(0, 10)
      const group = byDate.get(dateKey) ?? []
      group.push(ep)
      byDate.set(dateKey, group)
    }

    for (const [date, episodes] of byDate) {
      try {
        const result = await this.summarizeDay(date, episodes)

        // Create compacted episodic memory with fresh embedding
        const embedding = await generateEmbedding(result.summary, 'document')
        await this.episodic.create(userId, {
          type: 'reflection',
          content: result.summary,
          importance: 0.7,
          embedding,
          memoryType: 'episodic',
          metadata: {
            compacted_from: episodes.map(e => e.id),
            compacted_date: date,
            original_count: episodes.length,
          },
        })

        // Upsert extracted profile facts
        for (const fact of result.profileFacts) {
          await this.profile.upsert(userId, {
            category: fact.category,
            key: fact.key,
            value: fact.value,
            source: 'agent_inferred',
            confidence: 0.7,
          })
        }

        // Delete original working episodes
        await this.episodic.deleteByIds(episodes.map(e => e.id))

        console.log(`Compacted ${episodes.length} episodes for user ${userId} on ${date}`)
      } catch (err) {
        console.error(`Failed to compact ${date} for user ${userId}:`, err)
      }
    }
  }

  private async summarizeDay(date: string, episodes: Episode[]): Promise<CompactionResult> {
    if (!process.env.OPENROUTER_API_KEY) {
      // Fallback: simple concatenation when no API key
      const summary = `Summary for ${date}: ${episodes.map(e => e.content).join('; ').slice(0, 500)}`
      return { summary, profileFacts: [] }
    }

    const episodeTexts = episodes.map(e => `[${e.type}] ${e.content}`).join('\n\n')
    return generateJson<CompactionResult>({
      name: 'day_summary',
      schema: COMPACTION_SCHEMA,
      instructions: `You compact the memory of a fitness coach app. From the memory episodes of one day, produce:
1. A summary of 2 to 4 sentences with the key events.
2. The stable facts about the user. Return an empty list if there are none.`,
      input: `Date: ${date}\n\nEpisodes:\n${episodeTexts}`,
      effort: getModelConfig().effort,
    })
  }
}
