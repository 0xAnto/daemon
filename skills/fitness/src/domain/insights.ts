import { addDays } from './dates'
import { hardClash, sessionLabel } from './plan'
import type { PlanView, PlanViewSession, PlanViewWeek } from './plan-view'

export interface PlanInsight {
  id: string
  kind: string
  tone: 'good' | 'info' | 'warning'
  week: number
  sessionIds: string[]
  title: string
  detail: string
  source?: { name: string; url: string }
  action?:
    | { type: 'move'; sessionId: string; toDay: string; label: string }
    | { type: 'ask'; prompt: string; label: string }
}

const MAX_INSIGHTS = 4

// Product choices. knowledge/docs/10k-training.md says that no single safe percentage has good support.
const JUMP = { ratio: 1.3, km: 3, min: 20 }
const LIGHTER_RATIO = 0.8

/** knowledge/docs/10k-training.md: easy days between hard sessions, and small steps in weekly volume. */
const INTENSITY_REVIEW = {
  name: 'Stoggl and Sperlich 2015: Review of training intensity distribution',
  url: 'https://europepmc.org/article/PMC/PMC4621419',
}
/** knowledge/docs/10k-training.md, section "Taper before a 10K race". */
const TAPER_REVIEW = {
  name: 'Wang et al 2023: Tapering meta-analysis, PLOS ONE',
  url: 'https://journals.plos.org/plosone/article?id=10.1371%2Fjournal.pone.0282838',
}

type View = Omit<PlanView, 'insights'>

/** Rules for the current week and the next one, most important first. */
export function planInsights(view: View): PlanInsight[] {
  const first = Math.max(view.currentWeek, 1)
  const weeks = view.schedule.filter((w) => w.week === first || w.week === first + 1)
  return [
    ...missed(view, weeks),
    ...hardDays(view, weeks),
    ...weeks.flatMap((w) => volume(view, w)),
    ...onTrack(view, weeks),
  ].slice(0, MAX_INSIGHTS)
}

const bestMove = (view: View, s: PlanViewSession) => view.moves[s.id]?.find((m) => m.best)
const typeLabel = (s: PlanViewSession) => sessionLabel({ ...s, intensity: undefined })

function missed(view: View, weeks: PlanViewWeek[]): PlanInsight[] {
  const usedDates = new Set<string>()
  return weeks.flatMap((w) =>
    w.sessions.flatMap((s): PlanInsight[] => {
      const best = s.status === 'missed' ? bestMove(view, s) : undefined
      if (!best || usedDates.has(best.date)) return []
      usedDates.add(best.date)
      const isToday = best.date === view.today
      return [
        {
          id: `missed:${s.id}`,
          kind: 'missed',
          tone: 'warning',
          week: w.week,
          sessionIds: [s.id],
          title: `You missed the ${typeLabel(s)} on ${s.day}`,
          detail: `It still fits in this week: there is no other session ${isToday ? 'today' : `on ${best.day}`}.`,
          action: { type: 'move', sessionId: s.id, toDay: best.day, label: `Move to ${isToday ? 'today' : best.day}` },
        },
      ]
    }),
  )
}

function hardDays(view: View, weeks: PlanViewWeek[]): PlanInsight[] {
  const all = view.schedule.flatMap((w) => w.sessions).filter((s) => s.status !== 'missed')
  return weeks.flatMap((w): PlanInsight[] => {
    for (const later of w.sessions) {
      if (later.status !== 'today' && later.status !== 'upcoming') continue
      const earlier = all.find((s) => s.date === addDays(later.date, -1) && hardClash(s, later))
      if (!earlier) continue
      const pair = `${sessionLabel(earlier)} on ${earlier.day} and the ${sessionLabel(later)} on ${later.day}`
      const moved = [later, earlier].find((s) => bestMove(view, s))
      const best = moved && bestMove(view, moved)
      return [
        {
          id: `hard_days:${earlier.id}:${later.id}`,
          kind: 'hard_days',
          tone: 'warning',
          week: w.week,
          sessionIds: [earlier.id, later.id],
          title: 'Two hard days in a row',
          detail: `The ${pair} are next to each other. Put an easy day or a rest day between them.`,
          source: earlier.type === 'run' || later.type === 'run' ? INTENSITY_REVIEW : undefined,
          action:
            moved && best
              ? { type: 'move', sessionId: moved.id, toDay: best.day, label: `Move the ${typeLabel(moved)} to ${best.day}` }
              : {
                  type: 'ask',
                  prompt: `The ${pair} are on consecutive days. How can I put an easy day between them?`,
                  label: 'Ask the coach',
                },
        },
      ]
    }
    return []
  })
}

/** The planned running of two weeks in the same unit, or null if a run does not have a value for it. */
function runVolumes(a: PlanViewWeek, b: PlanViewWeek): { unit: 'km' | 'min'; a: number; b: number } | null {
  for (const [unit, key] of [['km', 'distanceKm'], ['min', 'durationMin']] as const) {
    const [x, y] = [a, b].map((w) => {
      const total = w.sessions.filter((s) => s.type === 'run').reduce((sum, s) => sum + (s[key] ?? NaN), 0)
      return Math.round(total * 10) / 10
    })
    if (x > 0 && y > 0) return { unit, a: x, b: y }
  }
  return null
}

function volume(view: View, week: PlanViewWeek): PlanInsight[] {
  // A plan that starts in the middle of week 1 has a short week 1. It is not a base for a comparison.
  const full = (n: number) => view.schedule.find((w) => w.week === n && w.startDate >= view.startDate)
  const previous = full(week.week - 1)
  const compared = previous && runVolumes(week, previous)
  if (!previous || !compared) return []
  const { unit, a: now, b: before } = compared
  const change = `Week ${week.week} plans ${now} ${unit} of running, after ${before} ${unit} in week ${previous.week}.`
  const base = { week: week.week, sessionIds: week.sessions.filter((s) => s.type === 'run').map((s) => s.id) }

  if (week.week === view.weeks && now <= before * LIGHTER_RATIO) {
    return [
      {
        ...base,
        id: `taper:${week.week}`,
        kind: 'taper',
        tone: 'info',
        title: 'The last week is lighter',
        detail: `${change} Before a race this is a taper, so do not add extra hard runs.`,
        source: TAPER_REVIEW,
      },
    ]
  }

  // The week after a light week goes back to the usual volume. That is not a jump.
  const older = full(week.week - 2)
  const olderVolumes = older && runVolumes(week, older)
  const usual = Math.max(before, olderVolumes?.unit === unit ? olderVolumes.b : 0)
  if (now < usual * JUMP.ratio || now - usual < JUMP[unit]) return []
  return [
    {
      ...base,
      id: `volume:${week.week}`,
      kind: 'volume',
      tone: 'warning',
      title: 'A big step up in running',
      detail: `${change} Small steps are better. Do less if you get new pain or sleep badly.`,
      source: INTENSITY_REVIEW,
      action: { type: 'ask', prompt: `${change} Is this step too big for me?`, label: 'Ask the coach' },
    },
  ]
}

function onTrack(view: View, weeks: PlanViewWeek[]): PlanInsight[] {
  const week = weeks.find((w) => w.week === view.currentWeek)
  if (!week || week.sessions.some((s) => s.status === 'missed')) return []
  const { sessions, done, doneKm } = week.load
  const complete = done === sessions
  if (!done || (done < 2 && !complete)) return []
  return [
    {
      id: `on_track:${week.week}`,
      kind: 'on_track',
      tone: 'good',
      week: week.week,
      sessionIds: week.sessions.filter((s) => s.status === 'done').map((s) => s.id),
      title: `${done} of ${sessions} sessions done`,
      detail: `${complete ? 'This week is complete' : 'You missed no session this week'}${doneKm ? `, with ${doneKm} km in total` : ''}.`,
    },
  ]
}
