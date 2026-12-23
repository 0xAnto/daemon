import type { ToolDefinition } from '@daemon/shared'
import { getSql } from '@daemon/db'
import { workoutLine } from '../context'
import { activePlan, loadPlans, loadWorkouts } from '../data'
import { dateIn } from '../domain/dates'
import { planStatus } from '../domain/plan'

const isGoal = (category: string, key: string) =>
  category === 'goals' || (category === 'fitness' && (key === 'goal' || key.endsWith('_goal')))

export const getPlan: ToolDefinition = {
  name: 'get_plan',
  description:
    'Get the active training plan, the IDs of all plans, and health facts. focus "today" gives today\'s sessions, "this_week" gives the week with the id and the status of each session, "goals" gives the user\'s goals and a plan overview.',
  parameters: {
    type: 'object',
    properties: {
      focus: {
        type: 'string',
        enum: ['today', 'this_week', 'goals'],
        description: 'What aspect of the plan to retrieve',
        default: 'goals',
      },
      week: {
        type: 'integer',
        minimum: 1,
        description: 'Only for focus "this_week": the week number of the plan, for example current_week + 1 for next week. Omit for the current week.',
      },
    },
    required: [],
  },
  skillId: 'fitness',
  execute: async (params: unknown, ctx) => {
    const { focus = 'goals', week } = (params ?? {}) as { focus?: string; week?: number }
    const [facts, plans, workouts] = await Promise.all([
      getSql()`SELECT category, key, value FROM profile_memory WHERE user_id = ${ctx.userId}`,
      loadPlans(ctx.userId),
      loadWorkouts(ctx.userId, ctx.timezone),
    ])
    const today = dateIn(ctx.timezone)
    const row = activePlan(plans)
    const plan = row ? planStatus(row, workouts, today, ctx.timezone) : null

    const common = {
      date: today,
      plan_id: plan?.id ?? null,
      plans: plans.map((p) => ({ id: p.id, name: p.data.name as string, active: p.data.active === true })),
      health_context: facts.filter((f) => f.category === 'health').map((f) => ({ key: f.key, value: f.value })),
    }
    const sessions = plan?.schedule.flatMap((w) => w.sessions.map(({ id, ...session }) => session)) ?? []

    if (focus === 'today') {
      return {
        ...common,
        sessions_today: sessions.filter((s) => s.date === today),
        next_session: sessions.find((s) => s.date > today && s.status === 'upcoming') ?? null,
        workouts_today: workouts.filter((w) => w.date === today).map(workoutLine),
      }
    }

    const position = plan && {
      name: plan.name,
      current_week: plan.currentWeek,
      weeks: plan.weeks,
      sessions_done_since_start: plan.completed,
      sessions_due_since_start: plan.planned,
    }

    if (focus === 'this_week') {
      return {
        ...common,
        plan: position,
        week: plan?.schedule.find((w) => w.week === (week ?? plan.currentWeek)) ?? null,
      }
    }

    return {
      ...common,
      goals: facts.filter((f) => isGoal(f.category, f.key)).map((f) => ({ key: f.key, value: f.value })),
      plan: plan && {
        ...position,
        goal: plan.goal,
        start_date: plan.startDate,
        notes: plan.notes,
        week_focus: plan.schedule.map((w) => `${w.week}: ${w.focus}`),
      },
    }
  },
}
