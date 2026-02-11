import type { SkillManifest } from '@daemon/shared'
import { logWorkout } from './tools/log-workout'
import { getProgress } from './tools/get-progress'
import { getPlan } from './tools/get-plan'
import { updateProfile } from './tools/update-profile'
import { removeProfile } from './tools/remove-profile'
import { saveTrainingPlan } from './tools/save-training-plan'
import { FITNESS_SYSTEM_PROMPT } from './prompts'

export const fitnessManifest: SkillManifest = {
  id: 'fitness',
  name: 'Fitness Coach',
  version: '0.1.0',
  description: 'Track workouts, monitor progress, and get personalized fitness coaching.',
  icon: 'dumbbell',

  personality: {
    role: 'You are a certified personal trainer and fitness coach.',
    tone: 'encouraging, knowledgeable, concise',
    instructions: FITNESS_SYSTEM_PROMPT,
    modelTier: 'standard',
  },

  tools: [logWorkout, getProgress, getPlan, updateProfile, removeProfile, saveTrainingPlan],

  memorySchema: {
    entityTypes: [
      {
        name: 'workout',
        schema: {
          type: 'object',
          properties: {
            type: { type: 'string' },
            duration_min: { type: 'number' },
            distance_km: { type: 'number' },
            exercises: { type: 'array', items: { type: 'string' } },
            notes: { type: 'string' },
            date: { type: 'string' },
            pace_per_km: { type: 'string' },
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
    profileKeys: ['fitness_goal', 'current_5k_time', 'fitness_level'],
  },

  permissions: [],
}
