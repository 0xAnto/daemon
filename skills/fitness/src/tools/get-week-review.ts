import type { ToolDefinition } from '@daemon/shared'
import { loadPlanView } from '../data'
import { addDays } from '../domain/dates'
import { amountLine } from '../domain/plan-change'
import { loadReview } from '../review-store'

const NEXT_STEP = {
  open: 'The review is open. The plan did not change. The user decides with the review card on the Plan page, or asks you to call adjust_week.',
  applied: 'The user applied these changes. They are in the plan.',
  kept: 'The user kept the plan.',
  expired: 'The time for this review is over, so it has no suggested changes.',
}

export const getWeekReview: ToolDefinition = {
  name: 'get_week_review',
  description:
    'Get the review of a plan week: planned and real training, and the changes that the app suggests for the next week. The suggested changes come from fixed, careful rules; an empty list means "keep the plan". Omit week for the review that is open now.',
  parameters: {
    type: 'object',
    properties: {
      week: { type: 'integer', minimum: 1, description: 'The week number of the plan. Omit for the review that is open now.' },
    },
    required: [],
  },
  skillId: 'fitness',
  execute: async (params: unknown, ctx) => {
    const { week } = (params ?? {}) as { week?: number }
    const review = await loadReview(ctx.userId, ctx.timezone, { week })
    if (!review) {
      const plan = await loadPlanView(ctx.userId, ctx.timezone, { readOnly: true })
      const present = plan?.schedule.find((w) => w.week === (week ?? plan.currentWeek))
      if (!plan || !present) return { status: 'none', message: plan ? 'The plan has no such week now.' : 'There is no active training plan.' }
      return {
        status: 'too_early',
        message: `The review of week ${present.week} starts on ${addDays(present.startDate, 6)}, or when each session is done.`,
        week: present.week,
        so_far: present.load,
        sessions: present.sessions.map((s) => `${s.day} ${s.date} ${amountLine(s)}: ${s.status}`),
      }
    }

    return {
      week: review.week,
      dates: `${review.startDate} to ${addDays(review.startDate, 6)}`,
      status: review.status,
      what_now: NEXT_STEP[review.status],
      feel: review.feel,
      headline: review.headline,
      avg_hr_of_runs: review.facts.avgHr,
      week_before: review.previous && {
        sessions: `${review.previous.sessionsDone} of ${review.previous.sessionsPlanned}`,
        km: `${review.previous.doneKm} of ${review.previous.plannedKm}`,
      },
      sessions: review.sessions.map(({ day, status, planned, actual }) => {
        const real = actual && [actual.distanceKm && `${actual.distanceKm} km`, actual.durationMin && `${actual.durationMin} min`].filter(Boolean)
        return `${day}: planned ${amountLine(planned)}; ${status}${real?.length ? ` with ${real.join(', ')}` : ''}`
      }),
      notes: review.notes.map((n) => n.text),
      next_week: review.nextWeek && {
        week: review.nextWeek.week,
        focus: review.nextWeek.focus,
        km_before_changes: review.nextWeek.plannedKm,
        km_with_changes: review.nextWeek.newKm,
      },
      suggested_changes: review.changes.map((c) => ({
        session_id: c.sessionId,
        from_day: c.day,
        now: `${amountLine(c.before)}: ${c.before.description}`,
        new: `${amountLine(c.after)}: ${c.after.description}`,
        reason: c.reason,
      })),
    }
  },
}
