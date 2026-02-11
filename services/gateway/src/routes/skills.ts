import { Hono } from 'hono'
import { getDb } from '@daemon/db'
import { sql } from 'drizzle-orm'
import type { AuthEnv } from '../middleware/auth'

const skills = new Hono<AuthEnv>()

export interface SkillInfo {
  id: string
  name: string
  description: string
  icon: string
  color: string
  status: 'active' | 'preview'
}

const skillCatalog: SkillInfo[] = [
  {
    id: 'fitness',
    name: 'Fitness',
    description: 'Track workouts, monitor progress, and get training plans',
    icon: 'dumbbell',
    color: '#22c55e',
    status: 'active',
  },
  {
    id: 'learning',
    name: 'Learning',
    description: 'Track practice sessions, learning plans, and skill progress',
    icon: 'book-open',
    color: '#818cf8',
    status: 'active',
  },
  {
    id: 'reminders',
    name: 'Reminders',
    description: 'Set reminders, track deadlines, and manage notifications',
    icon: 'bell',
    color: '#f59e0b',
    status: 'active',
  },
  {
    id: 'notes',
    name: 'Notes',
    description: 'Journal entries, quick notes, and AI-assisted writing',
    icon: 'notebook-pen',
    color: '#f59e0b',
    status: 'active',
  },
  {
    id: 'habits',
    name: 'Habits',
    description: 'Daily habit tracking, streaks, and consistency monitoring',
    icon: 'grid-3x3',
    color: '#10b981',
    status: 'active',
  },
  {
    id: 'calendar',
    name: 'Calendar',
    description: 'Schedule management, events, and daily timeline',
    icon: 'calendar-days',
    color: '#06b6d4',
    status: 'active',
  },
  {
    id: 'finance',
    name: 'Finance',
    description: 'Budget tracking, spending analysis, and transactions',
    icon: 'wallet',
    color: '#8b5cf6',
    status: 'preview',
  },
]

// GET /v1/skills
skills.get('/v1/skills', (c) => {
  return c.json({ skills: skillCatalog })
})

// GET /v1/skills/:skillId/summary
skills.get('/v1/skills/:skillId/summary', async (c) => {
  const userId = c.get('userId')
  const skillId = c.req.param('skillId')
  const db = getDb()

  try {
    switch (skillId) {
      case 'fitness': {
        const result = await db.execute(sql`
          SELECT
            COUNT(*) as total,
            COUNT(CASE WHEN created_at > now() - interval '7 days' THEN 1 END) as this_week
          FROM skill_data
          WHERE user_id = ${userId} AND skill_id = 'fitness' AND entity_type = 'workout'
        `)
        const row = (result as unknown as Record<string, unknown>[])[0] ?? {}
        return c.json({ summary: `${row.this_week ?? 0} workouts this week` })
      }

      case 'learning': {
        const result = await db.execute(sql`
          SELECT
            COUNT(*) as total,
            COUNT(CASE WHEN created_at > now() - interval '7 days' THEN 1 END) as this_week
          FROM skill_data
          WHERE user_id = ${userId} AND skill_id = 'learning' AND entity_type = 'practice_session'
        `)
        const row = (result as unknown as Record<string, unknown>[])[0] ?? {}
        return c.json({ summary: `${row.this_week ?? 0} sessions this week` })
      }

      case 'reminders': {
        const result = await db.execute(sql`
          SELECT
            COUNT(CASE WHEN status = 'pending' THEN 1 END) as pending,
            COUNT(CASE WHEN status = 'pending' AND due_at < now() THEN 1 END) as overdue
          FROM reminders
          WHERE user_id = ${userId}
        `)
        const row = (result as unknown as Record<string, unknown>[])[0] ?? {}
        const pending = Number(row.pending ?? 0)
        const overdue = Number(row.overdue ?? 0)
        if (overdue > 0) {
          return c.json({ summary: `${pending} pending, ${overdue} overdue` })
        }
        return c.json({ summary: `${pending} pending` })
      }

      case 'notes': {
        const result = await db.execute(sql`
          SELECT
            COUNT(*) as total,
            COUNT(CASE WHEN created_at > now() - interval '7 days' THEN 1 END) as this_week
          FROM skill_data
          WHERE user_id = ${userId} AND skill_id = 'notes' AND entity_type = 'note'
        `)
        const row = (result as unknown as Record<string, unknown>[])[0] ?? {}
        return c.json({ summary: `${row.total ?? 0} notes, ${row.this_week ?? 0} this week` })
      }

      case 'habits': {
        const result = await db.execute(sql`
          SELECT
            COUNT(DISTINCT CASE WHEN entity_type = 'habit_definition' THEN id END) as active,
            COUNT(DISTINCT CASE WHEN entity_type = 'habit_completion' AND created_at::date = CURRENT_DATE THEN id END) as today
          FROM skill_data
          WHERE user_id = ${userId} AND skill_id = 'habits'
        `)
        const row = (result as unknown as Record<string, unknown>[])[0] ?? {}
        return c.json({ summary: `${row.today ?? 0}/${row.active ?? 0} done today` })
      }

      case 'calendar': {
        const result = await db.execute(sql`
          SELECT
            COUNT(CASE WHEN due_at::date = CURRENT_DATE AND status = 'pending' THEN 1 END) as today,
            COUNT(CASE WHEN due_at > now() AND due_at < now() + interval '7 days' AND status = 'pending' THEN 1 END) as this_week
          FROM reminders
          WHERE user_id = ${userId}
        `)
        const row = (result as unknown as Record<string, unknown>[])[0] ?? {}
        return c.json({ summary: `${row.today ?? 0} today, ${row.this_week ?? 0} this week` })
      }

      default:
        return c.json({ summary: '' })
    }
  } catch (err) {
    console.error(`Skill summary error (${skillId}):`, err)
    return c.json({ summary: '' })
  }
})

export { skills }
