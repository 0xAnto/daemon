import type { ToolDefinition } from '@daemon/shared'
import { getDb } from '@daemon/db'
import { sql } from 'drizzle-orm'

export const listHabits: ToolDefinition = {
  name: 'list_habits',
  description: "List the user's habits with their current streaks and today's status.",
  parameters: {
    type: 'object',
    properties: {},
    required: [],
  },
  skillId: 'habits',
  riskLevel: 'safe',
  execute: async (_params: unknown, ctx) => {
    const db = getDb()
    const today = new Date().toISOString().slice(0, 10)

    // Fetch definitions
    const defs = await db.execute(sql`
      SELECT id, data FROM skill_data
      WHERE user_id = ${ctx.userId}
        AND skill_id = 'habits'
        AND entity_type = 'habit_definition'
      ORDER BY created_at ASC
    `)

    const definitions = defs as unknown as { id: string; data: Record<string, unknown> }[]

    // Fetch recent completions
    const comps = await db.execute(sql`
      SELECT data FROM skill_data
      WHERE user_id = ${ctx.userId}
        AND skill_id = 'habits'
        AND entity_type = 'habit_completion'
        AND created_at > now() - interval '30 days'
    `)

    const completions = comps as unknown as { data: Record<string, unknown> }[]

    // Build completion map
    const completionMap = new Map<string, Set<string>>()
    for (const comp of completions) {
      const habitId = comp.data.habit_id as string
      const date = comp.data.date as string
      if (!completionMap.has(habitId)) completionMap.set(habitId, new Set())
      completionMap.get(habitId)!.add(date)
    }

    const habits = definitions.map((def) => {
      const dates = completionMap.get(def.id) ?? new Set<string>()
      const completedToday = dates.has(today)

      // Calculate streak
      let streak = 0
      for (let i = 0; i < 30; i++) {
        const d = new Date()
        d.setDate(d.getDate() - i)
        if (dates.has(d.toISOString().slice(0, 10))) streak++
        else break
      }

      return {
        id: def.id,
        name: def.data.name,
        completed_today: completedToday,
        streak,
      }
    })

    return { habits, total: habits.length }
  },
}
