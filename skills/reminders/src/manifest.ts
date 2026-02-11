import type { SkillManifest } from '@daemon/shared'
import { createReminder } from './tools/create-reminder'
import { listReminders } from './tools/list-reminders'
import { completeReminder } from './tools/complete-reminder'
import { dismissReminder } from './tools/dismiss-reminder'
import { REMINDERS_SYSTEM_PROMPT } from './prompts'

export const remindersManifest: SkillManifest = {
  id: 'reminders',
  name: 'Reminders',
  version: '0.1.0',
  description: 'Set reminders, get notified, and manage your to-do list with natural language.',
  icon: 'bell',

  personality: {
    role: 'You are a helpful assistant that manages reminders and notifications.',
    tone: 'helpful, precise, concise',
    instructions: REMINDERS_SYSTEM_PROMPT,
    modelTier: 'standard',
  },

  tools: [createReminder, listReminders, completeReminder, dismissReminder],

  memorySchema: {
    entityTypes: [
      {
        name: 'reminder',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            message: { type: 'string' },
            due_at: { type: 'string' },
            recurrence: { type: 'object' },
            status: { type: 'string' },
          },
        },
      },
    ],
    profileKeys: [],
  },

  permissions: [],
}
