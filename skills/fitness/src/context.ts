import type { ToolContext } from '@daemon/shared'
import { activePlan, loadPlans, loadWorkouts } from './data'
import { DAYS, dateIn, weekday } from './domain/dates'
import { planStatus } from './domain/plan'
import { liftHistories } from './domain/strength'
import { exerciseLines, type Workout } from './domain/workout'

const clip = (text: string, max = 60) => (text.length > max ? `${text.slice(0, max - 1).toWellFormed()}…` : text)

/** One line for a prompt, for example "2026-03-02 run, 30 min, 5 km, 6:00/km". */
export function workoutLine(w: Workout): string {
  const exercises = exerciseLines(w)
  return [
    `${w.date} ${w.type}`,
    w.duration_min ? `${w.duration_min} min` : null,
    w.distance_km ? `${w.distance_km} km` : null,
    w.pace_per_km ? `${w.pace_per_km}/km` : null,
    w.avg_hr ? `avg HR ${w.avg_hr}` : null,
    w.elevation_m ? `+${w.elevation_m} m` : null,
    exercises.length ? clip(exercises.join('; '), 120) : null,
  ]
    .filter(Boolean)
    .join(', ')
}

export async function buildFitnessContext(ctx: ToolContext): Promise<string> {
  const [plans, workouts] = await Promise.all([loadPlans(ctx.userId), loadWorkouts(ctx.userId, ctx.timezone)])
  const today = dateIn(ctx.timezone)
  const lines = ['## Training data', `Today: ${DAYS[weekday(today)]} ${today}`]

  const row = activePlan(plans)
  if (row) {
    const plan = planStatus(row, workouts, today, ctx.timezone)
    const position =
      plan.currentWeek === 0
        ? `starts ${plan.startDate}`
        : plan.currentWeek > plan.weeks
          ? `ended (${plan.weeks} weeks)`
          : `week ${plan.currentWeek} of ${plan.weeks}`
    lines.push(
      `Active plan: "${plan.name}", goal: ${clip(plan.goal, 100)}. ${position}. Since the start of the plan (all weeks): ${plan.completed} of ${plan.planned} sessions done.`,
    )
    const week = plan.schedule.find((w) => w.week === plan.currentWeek)
    if (week) {
      lines.push(`This week (${clip(week.focus)}):`)
      for (const s of week.sessions) {
        lines.push(`- ${s.day.slice(0, 3)} ${s.date} ${s.type}: ${clip(s.description)} [${s.status}]`)
      }
    }
  } else {
    lines.push('No active training plan.')
  }

  if (workouts.length) {
    lines.push('Last workouts:', ...workouts.slice(0, 5).map((w) => `- ${workoutLine(w)}`))
  }

  const lifts = liftHistories(workouts).slice(0, 6)
  if (lifts.length) {
    lines.push('Best lifts:')
    for (const { exercise, best } of lifts) {
      const set = best.weightKg ? `${best.weightKg} kg x ${best.reps}` : `${best.reps} reps`
      lines.push(`- ${exercise}: ${set}${best.e1rmKg ? `, est. 1RM ${best.e1rmKg} kg` : ''} (${best.date})`)
    }
  }
  return lines.join('\n')
}
