import type { SkillManifest } from '@daemon/shared'
import { logWorkout } from './tools/log-workout'
import { getProgress } from './tools/get-progress'
import { getPlan } from './tools/get-plan'
import { saveTrainingPlan } from './tools/save-training-plan'
import { deleteTrainingPlan } from './tools/delete-training-plan'
import { moveSessionTool } from './tools/move-session'
import { getWeekReview } from './tools/get-week-review'
import { adjustWeekTool } from './tools/adjust-week'
import { FITNESS_SYSTEM_PROMPT } from './prompts'
import { buildFitnessContext } from './context'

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
  },

  tools: [
    logWorkout,
    getProgress,
    getPlan,
    getWeekReview,
    saveTrainingPlan,
    moveSessionTool,
    adjustWeekTool,
    deleteTrainingPlan,
  ],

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
            exercises: {
              type: 'array',
              items: { type: 'object', properties: { name: { type: 'string' }, sets: { type: 'array' } } },
            },
            notes: { type: 'string' },
            date: { type: 'string' },
            pace_per_km: { type: 'string' },
            started_at: { type: 'string' },
            avg_hr: { type: 'number' },
            max_hr: { type: 'number' },
            elevation_m: { type: 'number' },
            splits: { type: 'array' },
            title: { type: 'string' },
            source: { type: 'string' },
            import_id: { type: 'string' },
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
            start_date: { type: 'string' },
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

  buildContext: buildFitnessContext,
}
