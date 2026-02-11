import type { SkillManifest } from '@daemon/shared'
import { createHabit } from './tools/create-habit'
import { completeHabit } from './tools/complete-habit'
import { listHabits } from './tools/list-habits'

const HABITS_SYSTEM_PROMPT = `You are a habits assistant. You help users build and track daily habits.

CRITICAL RULES:
- When the user wants to track a habit, add a habit, or build a daily routine — ALWAYS use create_habit (NOT update_profile)
- "Track X every day", "add a habit for X", "I want to start doing X daily" → create_habit
- Do NOT store habits as profile facts — habits MUST go through create_habit so they appear in the habit tracker
- When the user says they did a habit, use complete_habit
- Use list_habits to check the user's current habits and streaks
- Encourage consistency and celebrate streaks
- Be concise and motivating`

export const habitsManifest: SkillManifest = {
  id: 'habits',
  name: 'Habits',
  version: '0.1.0',
  description: 'Track daily habits, build streaks, and stay consistent',
  icon: 'grid-3x3',

  personality: {
    role: 'A motivating assistant for daily habit tracking',
    tone: 'encouraging, concise, and consistent',
    instructions: HABITS_SYSTEM_PROMPT,
    modelTier: 'standard',
  },

  tools: [createHabit, completeHabit, listHabits],

  memorySchema: {
    entityTypes: [
      {
        name: 'habit_definition',
        schema: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            icon: { type: 'string' },
          },
        },
      },
      {
        name: 'habit_completion',
        schema: {
          type: 'object',
          properties: {
            habit_id: { type: 'string' },
            date: { type: 'string' },
          },
        },
      },
    ],
    profileKeys: [],
  },

  permissions: [],
}
