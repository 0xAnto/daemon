import type { SkillManifest } from '@daemon/shared'
import { saveLearningPlan } from './tools/save-learning-plan'
import { getLearningPlan } from './tools/get-learning-plan'
import { logPractice } from './tools/log-practice'
import { updateProfile } from './tools/update-profile'
import { removeProfile } from './tools/remove-profile'
import { LEARNING_SYSTEM_PROMPT } from './prompts'

export const learningManifest: SkillManifest = {
  id: 'learning',
  name: 'Learning Coach',
  version: '0.1.0',
  description: 'Create learning plans, track practice sessions, and get personalized learning coaching.',
  icon: 'book-open',

  personality: {
    role: 'You are a knowledgeable learning coach.',
    tone: 'encouraging, knowledgeable, concise',
    instructions: LEARNING_SYSTEM_PROMPT,
    modelTier: 'standard',
  },

  tools: [saveLearningPlan, getLearningPlan, logPractice, updateProfile, removeProfile],

  memorySchema: {
    entityTypes: [
      {
        name: 'practice_session',
        schema: {
          type: 'object',
          properties: {
            subject: { type: 'string' },
            duration_min: { type: 'number' },
            topic: { type: 'string' },
            notes: { type: 'string' },
            difficulty: { type: 'string' },
            date: { type: 'string' },
          },
        },
      },
      {
        name: 'training_plan',
        schema: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            goal: { type: 'string' },
            weeks: { type: 'number' },
            sessions_per_week: { type: 'number' },
            schedule: { type: 'array' },
            notes: { type: 'string' },
            active: { type: 'boolean' },
            created_by_ai: { type: 'boolean' },
          },
        },
      },
    ],
    profileKeys: ['learning_goal', 'learning_style', 'skill_level'],
  },

  permissions: [],
}
