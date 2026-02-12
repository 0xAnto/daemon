import OpenAI from 'openai'
import type { Sql } from '@daemon/db'
import { EpisodicMemoryStore } from './episodic'
import { ProfileMemoryStore } from './profile'
import { generateEmbedding } from './embeddings'
import type { Episode } from '@daemon/shared'

const COMPACTION_MODEL = 'gpt-4.1-mini'

interface CompactionResult {
  summary: string
  profileFacts: { category: string; key: string; value: string }[]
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
        const embedding = await generateEmbedding(result.summary)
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
    if (!process.env.OPENAI_API_KEY) {
      // Fallback: simple concatenation when no API key
      const summary = `Summary for ${date}: ${episodes.map(e => e.content).join('; ').slice(0, 500)}`
      return { summary, profileFacts: [] }
    }

    const client = new OpenAI()
    const episodeTexts = episodes.map(e => `[${e.type}] ${e.content}`).join('\n\n')

    const response = await client.responses.create({
      model: COMPACTION_MODEL,
      input: [
        {
          role: 'developer',
          content: `You are a memory compaction system. Given a day's worth of memory episodes from a personal AI assistant, produce:
1. A concise 2-4 sentence summary capturing the key events and interactions
2. Any stable profile facts you can extract (category/key/value triples)

Respond in JSON format:
{
  "summary": "...",
  "profileFacts": [{"category": "...", "key": "...", "value": "..."}]
}

Categories for profile facts: preferences, health, fitness, work, relationships, goals, habits, personal_info`,
        },
        {
          role: 'user',
          content: `Date: ${date}\n\nEpisodes:\n${episodeTexts}`,
        },
      ],
    })

    try {
      const text = response.output_text
      const parsed = JSON.parse(text) as CompactionResult
      return {
        summary: parsed.summary || `Events on ${date}`,
        profileFacts: Array.isArray(parsed.profileFacts) ? parsed.profileFacts : [],
      }
    } catch {
      return {
        summary: `Events on ${date}: ${episodes.map(e => e.content).join('; ').slice(0, 500)}`,
        profileFacts: [],
      }
    }
  }
}
