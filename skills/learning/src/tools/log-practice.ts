import type { ToolDefinition } from '@daemon/shared'
import { getDb, skillData } from '@daemon/db'

export const logPractice: ToolDefinition = {
  name: 'log_practice',
  description: 'Log a completed practice session. Call this when the user reports they practiced a skill.',
  parameters: {
    type: 'object',
    properties: {
      subject: {
        type: 'string',
        description: 'What skill was practiced (e.g. "guitar", "Spanish", "piano")',
      },
      duration_min: {
        type: 'number',
        minimum: 1,
        maximum: 480,
        description: 'Duration in minutes',
      },
      topic: {
        type: 'string',
        description: 'What was practiced (e.g. "open chords", "verb conjugation")',
      },
      notes: {
        type: 'string',
        maxLength: 1000,
        description: 'Additional notes about the session',
      },
      difficulty: {
        type: 'string',
        enum: ['easy', 'moderate', 'hard'],
        description: 'How difficult the session felt',
      },
    },
    required: ['subject', 'duration_min'],
  },
  skillId: 'learning',
  riskLevel: 'safe',
  execute: async (params: unknown, ctx) => {
    const input = params as Record<string, unknown>
    const db = getDb()

    const practiceData: Record<string, unknown> = {
      subject: input.subject,
      duration_min: input.duration_min,
      topic: input.topic,
      notes: input.notes,
      difficulty: input.difficulty,
      date: new Date().toISOString().split('T')[0],
    }

    const [row] = await db
      .insert(skillData)
      .values({
        userId: ctx.userId,
        skillId: 'learning',
        entityType: 'practice_session',
        data: practiceData,
      })
      .returning({ id: skillData.id })

    return {
      success: true,
      practice_id: row.id,
      message: `Logged ${input.subject} practice session (${input.duration_min} min${input.topic ? `, topic: ${input.topic}` : ''})`,
    }
  },
}
