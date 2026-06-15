import { Hono } from 'hono'
import { getSql } from '@daemon/db'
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

export const skillCatalog: SkillInfo[] = [
  {
    id: 'fitness',
    name: 'Fitness',
    description: 'Track workouts, monitor progress, and get training plans',
    icon: 'dumbbell',
    color: '#a1a1aa',
    status: 'active',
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
  const sql = getSql()

  try {
    if (skillId === 'fitness') {
      const [row] = await sql`
        SELECT COUNT(CASE WHEN created_at > now() - interval '7 days' THEN 1 END) as this_week
        FROM skill_data
        WHERE user_id = ${userId} AND skill_id = 'fitness' AND entity_type = 'workout'
      `
      return c.json({ summary: `${row.this_week ?? 0} workouts this week` })
    }
    return c.json({ summary: '' })
  } catch (err) {
    console.error(`Skill summary error (${skillId}):`, err)
    return c.json({ summary: '' })
  }
})

export { skills }
