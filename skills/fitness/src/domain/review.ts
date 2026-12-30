import { addDays, mondayOf } from './dates'
import { sessionType, type PlanRow } from './plan'
import {
  REST,
  hasAmounts,
  roundKm,
  roundMin,
  sameValues,
  sessionValues,
  type PlanChange,
  type SessionValues,
} from './plan-change'
import { planView, type PlanViewSession, type PlanViewWeek } from './plan-view'
import type { Workout } from './workout'

export const FEELS = ['easy', 'right', 'hard', 'pain'] as const
export type Feel = (typeof FEELS)[number]

export interface WeekFacts {
  sessionsDone: number
  sessionsPlanned: number
  plannedKm: number
  doneKm: number
  plannedMin: number
  doneMin: number
  avgHr?: number
}

export interface WeekReview {
  planId: string
  week: number
  /** Monday. */
  startDate: string
  status: 'open' | 'applied' | 'kept' | 'expired'
  feel?: Feel
  facts: WeekFacts
  previous?: WeekFacts
  sessions: {
    id: string
    day: string
    date: string
    status: string
    planned: SessionValues
    actual?: { durationMin?: number; distanceKm?: number; pacePerKm?: string; avgHr?: number }
  }[]
  headline: string
  notes: { tone: 'good' | 'info' | 'warning'; text: string; source?: { name: string; url: string } }[]
  nextWeek?: { week: number; startDate: string; focus: string; plannedKm: number; newKm: number }
  /** Empty = keep the plan. */
  changes: PlanChange[]
  version: string
  canUndo: boolean
}

/** What the plan data keeps in `reviews[week]`. `changes` has the values before the change, for undo. */
export interface StoredReview {
  status: 'applied' | 'kept'
  feel?: Feel
  decided_at: string
  changes: PlanChange[]
}

// All values here are product choices. The knowledge base gives directions, but no exact limits.
const RULES = {
  /** Less than this part of the planned running is "a clear part was not done". */
  lowShare: 0.75,
  hardFactor: 0.8,
  painFactor: 0.5,
  /** A session never becomes smaller than this part of the plan, or than these minimums. */
  minFactor: 0.5,
  minKm: 3,
  minMin: 20,
  /** A volume difference below 10% does not change the plan. */
  minCut: 0.9,
  /** A next week at or below this part of the present plan is already a lighter week. */
  lighter: 0.8,
  longRun: { days: 28, ratio: 1.1, km: 1, min: 5, done: 0.75, clearlyLonger: 1.2 },
  /** The review closes at the end of the Wednesday after the week. */
  openDaysAfterSunday: 3,
}

/** knowledge/docs/10k-training.md, section "Long run and volume for 10K runners". */
const VOLUME_SOURCE = {
  name: 'Stoggl and Sperlich 2015: Review of training intensity distribution',
  url: 'https://europepmc.org/article/PMC/PMC4621419',
}
/** knowledge/docs/knee-pain-in-runners.md, sections "First steps" and "When a runner should get medical care". */
const KNEE_SOURCE = { name: 'NHS: Knee pain', url: 'https://www.nhs.uk/symptoms/knee-pain/' }
/** knowledge/docs/10k-training.md, section "Readiness for 10K training". */
const PROGRESS_SOURCE = {
  name: 'NHS: Get running with Couch to 5K',
  url: 'https://www.nhs.uk/better-health/get-active/get-running-with-couch-to-5k/',
}

const HARD_WORDS = /\b(?:tempo|threshold|intervals?|repeats?|repetitions|fartlek|sprints?)\b/i
const RACE_WORDS = /\brace\b(?![\s-]*(?:pace|effort|rhythm|speed))|\btime[\s-]trial\b|\bparkrun\b/i

type Unit = 'km' | 'min' | 'runs'

const sum = (values: (number | undefined)[]) => Math.round(values.reduce<number>((total, v) => total + (v ?? 0), 0) * 10) / 10
const training = (week: PlanViewWeek) => week.sessions.filter((s) => s.type !== 'rest')
const runsOf = (week: PlanViewWeek) => week.sessions.filter((s) => s.type === 'run')
const canChange = (s: PlanViewSession) => s.status === 'today' || s.status === 'upcoming'
const isRace = (s: PlanViewSession) => RACE_WORDS.test(s.description)
const isHard = (s: PlanViewSession) => s.intensity === 'hard' || (!s.intensity && s.type === 'run' && (HARD_WORDS.test(s.description) || isRace(s)))
const plannedIn = (s: PlanViewSession, unit: Unit) => (unit === 'km' ? s.distanceKm : unit === 'min' ? s.durationMin : 1)
const doneIn = (w: Workout, unit: Unit) => (unit === 'km' ? w.distance_km : unit === 'min' ? w.duration_min : 1)

function runsBetween(workouts: Workout[], from: string, to: string): Workout[] {
  return workouts.filter((w) => sessionType(w.type) === 'run' && w.date >= from && w.date <= to)
}

const weekRuns = (week: PlanViewWeek, workouts: Workout[]) => runsBetween(workouts, week.startDate, addDays(week.startDate, 6))

/** The first unit that each planned run and each real run has. A partial total would look like a missed run. */
function commonUnit(planned: PlanViewSession[], actual: Workout[]): Unit {
  return (['km', 'min'] as const).find((u) => planned.every((s) => plannedIn(s, u)) && actual.every((w) => doneIn(w, u))) ?? 'runs'
}

/** The run that the plan calls long, or the easy run that is clearly longer than the other runs. */
function longRun(week: PlanViewWeek): PlanViewSession | undefined {
  const runs = runsOf(week).filter((s) => !isRace(s))
  const named = runs.find((s) => /\blong(?:er|est)?\b(?! as\b)/i.test(s.description))
  if (named || runs.length < 2) return named
  const unit = commonUnit(runs, [])
  if (unit === 'runs') return undefined
  const [first, second] = [...runs].sort((a, b) => plannedIn(b, unit)! - plannedIn(a, unit)!)
  const longer = plannedIn(first, unit)! >= plannedIn(second, unit)! * RULES.longRun.clearlyLonger
  return longer && !isHard(first) ? first : undefined
}

/** The review of one week, or null if the plan does not have this week or if it is too early for the review. */
export function weekReview(
  row: PlanRow,
  workouts: Workout[],
  today: string,
  timezone: string,
  weekNumber: number,
  answer?: Feel,
): WeekReview | null {
  const view = planView(row, workouts, today, timezone, { readOnly: true })
  const week = view.schedule.find((w) => w.week === weekNumber)
  if (!week || !training(week).length || today < reviewDue(week)) return null

  const stored = (row.data.reviews as Record<string, StoredReview> | undefined)?.[weekNumber]
  const inTime = today <= addDays(week.startDate, 6 + RULES.openDaysAfterSunday)
  const status = stored?.status ?? (inTime ? 'open' : 'expired')
  const feel = stored ? stored.feel : answer
  const next = view.schedule.find((w) => w.week === weekNumber + 1)
  const inNext = new Map(next?.sessions.map((s) => [s.id, s]))

  const changes =
    stored?.changes.flatMap((c) => {
      const session = inNext.get(c.sessionId)
      return session ? [{ ...c, day: session.day, date: session.date }] : []
    }) ?? (status === 'open' && next ? suggestChanges(week, next, next.week === view.weeks, workouts, today, feel) : [])

  const facts = weekFacts(week, workouts)
  const before = view.schedule.find((w) => w.week === weekNumber - 1 && training(w).length)
  const sessions = training(week).map((s) => ({
    id: s.id,
    day: s.day,
    date: s.date,
    status: s.status,
    planned: sessionValues(s),
    ...(s.workout && {
      actual: {
        durationMin: s.workout.durationMin,
        distanceKm: s.workout.distanceKm,
        pacePerKm: s.workout.pacePerKm,
        avgHr: s.workout.avgHr,
      },
    }),
  }))
  const changed = new Map(changes.map((c) => [c.sessionId, c]))
  const nextKm = (value: (s: PlanViewSession) => SessionValues) =>
    sum(next!.sessions.map(value).map((v) => (v.type === 'rest' ? 0 : v.distanceKm)))

  return {
    planId: row.id,
    week: weekNumber,
    startDate: week.startDate,
    status,
    feel,
    facts,
    previous: before && weekFacts(before, workouts),
    sessions,
    headline: headline(week, facts, workouts),
    notes: weekNotes(week, extraRuns(week, workouts), feel, status === 'open' && !changes.length),
    nextWeek: next && {
      week: next.week,
      startDate: next.startDate,
      focus: next.focus,
      plannedKm: nextKm((s) => changed.get(s.id)?.before ?? sessionValues(s)),
      newKm: nextKm((s) => (stored ? undefined : changed.get(s.id)?.after) ?? sessionValues(s)),
    },
    changes,
    version: Bun.hash(JSON.stringify([status, facts, sessions, changes])).toString(36),
    canUndo: !!stored && (inTime || changes.some((c) => canRestore(inNext.get(c.sessionId), c, today))),
  }
}

/** The review that is open now, or the last decided one of the present or the previous week. */
export function currentReview(row: PlanRow, workouts: Workout[], today: string, timezone: string, feel?: Feel): WeekReview | null {
  const { schedule } = planView(row, workouts, today, timezone, { readOnly: true })
  const monday = mondayOf(today)
  const reviews = [monday, addDays(monday, -7)].flatMap((start) => {
    const week = schedule.find((w) => w.startDate === start)
    return (week && weekReview(row, workouts, today, timezone, week.week, feel)) ?? []
  })
  return reviews.find((r) => r.status === 'open') ?? reviews.find((r) => r.status !== 'expired') ?? null
}

/** The first day of the review: Sunday, or earlier if each session is done. */
export function reviewDue(week: PlanViewWeek): string {
  return training(week).every((s) => s.status === 'done') ? week.startDate : addDays(week.startDate, 6)
}

/** True if undo can put back the values: nobody changed them again, and the session is still to do. A new day is fine. */
export function canRestore(session: PlanViewSession | undefined, change: PlanChange, today: string): boolean {
  return !!session && session.status !== 'done' && session.date >= today && sameValues(sessionValues(session), change.after)
}

function extraRuns(week: PlanViewWeek, workouts: Workout[]): Workout[] {
  const used = new Set(week.sessions.map((s) => s.workoutId))
  return weekRuns(week, workouts).filter((w) => !used.has(w.id))
}

/** Planned sessions and their results, plus runs outside the plan. A long walk must not count as training. */
function weekFacts(week: PlanViewWeek, workouts: Workout[]): WeekFacts {
  const planned = training(week)
  const extra = extraRuns(week, workouts)
  const runs = weekRuns(week, workouts).filter((w) => w.avg_hr)
  const hrMinutes = sum(runs.map((w) => w.duration_min ?? 1))
  return {
    sessionsDone: week.load.done,
    sessionsPlanned: week.load.sessions,
    plannedKm: week.load.plannedKm,
    doneKm: sum([week.load.doneKm, ...extra.map((w) => w.distance_km)]),
    plannedMin: Math.round(sum(planned.map((s) => s.durationMin))),
    doneMin: Math.round(sum([week.load.doneMin, ...extra.map((w) => w.duration_min)])),
    avgHr: runs.length ? Math.round(sum(runs.map((w) => w.avg_hr! * (w.duration_min ?? 1))) / hrMinutes) : undefined,
  }
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

function headline(week: PlanViewWeek, facts: WeekFacts, workouts: Workout[]): string {
  const runs = runsOf(week)
  const unit = runs.length ? commonUnit(runs, weekRuns(week, workouts)) : 'runs'
  const amount =
    unit === 'km'
      ? ` and ${facts.doneKm} of ${facts.plannedKm} km`
      : unit === 'min' && training(week).every((s) => s.durationMin)
        ? ` and ${facts.doneMin} of ${facts.plannedMin} min`
        : ''
  return `You did ${facts.sessionsDone} of ${plural(facts.sessionsPlanned, 'session')}${amount}.`
}

function weekNotes(week: PlanViewWeek, extra: Workout[], feel: Feel | undefined, keepsPlan: boolean): WeekReview['notes'] {
  const result: WeekReview['notes'] = []
  const sessions = training(week)
  const missed = sessions.filter((s) => s.status === 'missed').length
  if (feel === 'pain') {
    result.push(
      {
        tone: 'warning',
        text: 'Rest from each activity that hurts. See a doctor or a physiotherapist if the pain continues, and at once if it is severe or there is swelling.',
      },
      {
        tone: 'warning',
        text: 'Do not run on a painful knee. See a doctor or a physiotherapist if the knee pain has not gone after a week.',
        source: KNEE_SOURCE,
      },
    )
  }
  if (sessions.some((s) => s.status === 'today')) {
    result.push({ tone: 'info', text: 'You still have a session today. Log it first, because it can change this review.' })
  }
  if (feel === 'easy') {
    result.push({
      tone: 'good',
      text: 'It felt easy, but do not add more. Repeat a similar run 3 or 4 times before you increase the pace or the distance.',
      source: PROGRESS_SOURCE,
    })
  }
  if (missed && keepsPlan && feel !== 'pain') {
    result.push({ tone: 'info', text: `You missed ${plural(missed, 'session')}. Do not add it to next week. The plan stays as it is.` })
  }
  if (extra.length) {
    const km = sum(extra.map((w) => w.distance_km))
    result.push({ tone: 'info', text: `You also did ${plural(extra.length, 'run')} outside the plan${km ? ` (${km} km)` : ''}. The totals include this.` })
  }
  if (sessions.every((s) => s.status === 'done')) result.push({ tone: 'good', text: 'You did each session of this week.' })
  return result.slice(0, 3)
}

interface VolumeCut {
  factor: number
  reason: string
}

function suggestChanges(
  week: PlanViewWeek,
  next: PlanViewWeek,
  isLastWeek: boolean,
  workouts: Workout[],
  today: string,
  feel: Feel | undefined,
): PlanChange[] {
  const pain = feel === 'pain'
  const actual = weekRuns(week, workouts)
  const unit = commonUnit([...runsOf(week), ...runsOf(next)], actual)
  const planned = sum(runsOf(week).map((s) => plannedIn(s, unit)))
  const nextPlanned = sum(runsOf(next).map((s) => plannedIn(s, unit)))
  const hasRace = next.sessions.some(isRace)
  const lighter = hasRace || nextPlanned <= planned * RULES.lighter
  const taper = hasRace || (isLastWeek && lighter)

  const ease = pain || (feel === 'hard' && !taper) ? hardSessionsToEase(next, pain) : new Set<string>()
  const long = longRunLimit(week, next, workouts, today)
  /** A run that stays as it is, because its text and its distance belong together. */
  const isFixed = (s: PlanViewSession) =>
    !canChange(s) ||
    (!pain && (isRace(s) || (hasAmounts(s.description) && (/\bwalk/i.test(s.description) || (isHard(s) && !ease.has(s.id))))))

  const cut = volumeCut()

  return next.sessions.flatMap((s): PlanChange[] => {
    if (!canChange(s)) return []
    const before = sessionValues(s)
    const change = s.type === 'run' ? changedRun(s, before) : ease.has(s.id) ? easierSession(before, pain, week.week) : null
    if (!change || sameValues(before, change.after)) return []
    return [{ sessionId: s.id, day: s.day, date: s.date, before, ...change }]
  })

  function volumeCut(): VolumeCut | null {
    if (pain) return { factor: RULES.painFactor, reason: '' }
    if (lighter || !planned) return null

    // A run of today is not missed yet.
    const pending = sum(runsOf(week).filter((s) => s.status === 'today').map((s) => plannedIn(s, unit)))
    const real = sum(actual.map((w) => doneIn(w, unit)))
    const done = real + pending
    const targets: { target: number; reason: string }[] = []

    const missed = runsOf(week).filter((s) => s.status === 'missed')
    const oneEasyMiss = missed.length === 1 && !isHard(missed[0]) && missed[0].id !== longRun(week)?.id
    const expected = planned - (oneEasyMiss ? plannedIn(missed[0], unit)! : 0)
    if (done < expected * RULES.lowShare) {
      const weekBefore = runsBetween(workouts, addDays(week.startDate, -7), addDays(week.startDate, -1))
      const doneBefore = sum(weekBefore.map((w) => doneIn(w, unit)))
      const amount = unit === 'runs' ? `did ${real} of ${plural(planned, 'run')}` : `ran ${real} of ${planned} ${unit}`
      targets.push({
        // One bad week does not remove the fitness of the week before.
        target: (done + Math.max(done, doneBefore)) / 2,
        reason: `You ${amount} in week ${week.week}. Weekly volume should rise in small steps from your real level.`,
      })
    }
    if (feel === 'hard') {
      targets.push({
        target: done * RULES.hardFactor,
        reason: `Week ${week.week} felt hard. A higher effort than usual is a sign to hold or reduce the volume.`,
      })
    }
    const lowest = targets.sort((a, b) => a.target - b.target)[0]
    if (!lowest || lowest.target >= nextPlanned * RULES.minCut) return null
    const free = sum(runsOf(next).filter((s) => !isFixed(s)).map((s) => plannedIn(s, unit)))
    if (!free) return null
    const factor = (lowest.target - (nextPlanned - free)) / free
    return { factor: Math.min(Math.max(factor, RULES.minFactor), 1), reason: lowest.reason }
  }

  function changedRun(s: PlanViewSession, before: SessionValues): Pick<PlanChange, 'after' | 'reason' | 'source'> | null {
    const limit = long?.sessionId === s.id && !isRace(s) && !/\bwalk/i.test(s.description) ? long : null
    const eased = ease.has(s.id)
    if (isFixed(s) && !limit) return null

    const scaled = resize(before, isFixed(s) ? 1 : (cut?.factor ?? 1), Infinity)
    const amounts = limit ? resize(before, isFixed(s) ? 1 : (cut?.factor ?? 1), limit.max) : scaled
    const shorter = amounts.distanceKm !== before.distanceKm || amounts.durationMin !== before.durationMin
    const limited = amounts.distanceKm !== scaled.distanceKm || amounts.durationMin !== scaled.durationMin

    if (pain) {
      return {
        after: { ...before, ...amounts, ...PAIN_RUN },
        reason: isRace(s)
          ? 'You reported pain. Do not race with pain. If the pain is gone before this day, you can keep the race.'
          : 'You reported pain. Run only if the pain is gone, and then short and easy.',
      }
    }
    if (!shorter && !eased) return null
    const after = { ...before, ...amounts, ...((eased || hasAmounts(before.description)) && easyRun(longRun(next)?.id === s.id)) }
    if (eased) return { after, reason: oneHardSession(week.week) }
    if (limited) return { after, reason: limit!.reason }
    return { after, reason: cut!.reason, source: VOLUME_SOURCE }
  }
}

const oneHardSession = (week: number) => `Week ${week} felt hard, so next week has at most one hard session.`

const PAIN_RUN = { description: 'Easy run or walk, only without pain. Stop if the pain comes back.', intensity: 'easy' }

const easyRun = (long: boolean) => ({
  description: `${long ? 'Long easy' : 'Easy'} run at a pace that lets you talk in full sentences`,
  intensity: 'easy',
})

/** All hard sessions with pain. If not, all but one: a race, a hard session that is done, or the first hard run. */
function hardSessionsToEase(next: PlanViewWeek, pain: boolean): Set<string> {
  const hard = next.sessions.filter((s) => s.type !== 'rest' && isHard(s))
  const open = hard.filter(canChange)
  if (pain) return new Set(open.map((s) => s.id))
  const keep = hard.find((s) => s.status === 'done' || isRace(s)) ?? open.find((s) => s.type === 'run') ?? open[0]
  return new Set(open.filter((s) => s !== keep && !isRace(s)).map((s) => s.id))
}

/** The longest next long run that is a small step from the recent runs, if the user did not do the last long run. */
function longRunLimit(
  week: PlanViewWeek,
  next: PlanViewWeek,
  workouts: Workout[],
  today: string,
): { sessionId: string; max: number; reason: string } | null {
  const last = longRun(week)
  const session = longRun(next)
  if (!last || !session || last.status === 'today') return null
  const unit: Unit | null = session.distanceKm ? 'km' : session.durationMin ? 'min' : null
  if (!unit) return null
  const { days, ratio, done } = RULES.longRun
  const longest = (runs: Workout[]) => Math.max(0, ...runs.map((w) => doneIn(w, unit) ?? 0))

  const target = plannedIn(last, unit)
  const result = last.status === 'done' ? (unit === 'km' ? last.workout?.distanceKm : last.workout?.durationMin) : undefined
  const noResult = last.status === 'done' && (!target || !result)
  if (noResult || (target && longest(weekRuns(week, workouts)) >= target * done)) return null

  const recent = longest(runsBetween(workouts, addDays(today, 1 - days), today))
  const max = recent && Math.max(recent * ratio, recent + RULES.longRun[unit === 'km' ? 'km' : 'min'])
  if (max >= plannedIn(session, unit)!) return null
  return {
    sessionId: session.id,
    max,
    reason: recent
      ? `You did not do the full long run in week ${week.week}. Your longest run of the last 4 weeks is ${recent} ${unit}, so this one is only a small step from it.`
      : `You did not do the long run in week ${week.week}, and there is no run in the last 4 weeks.`,
  }
}

/** Smaller amounts, never larger. The time follows the distance, so the pace stays the same. */
function resize(v: SessionValues, factor: number, max: number): Pick<SessionValues, 'distanceKm' | 'durationMin'> {
  const { distanceKm, durationMin } = v
  const size = (from: number, min: number, round: (n: number) => number, step: number) => {
    const scaled = factor < 1 ? round(Math.max(from * factor, Math.min(from, min))) : from
    const limited = scaled > max ? Math.max(Math.floor(max / step) * step, round(from * RULES.minFactor)) : scaled
    return Math.min(from, limited)
  }
  if (distanceKm) {
    const km = size(distanceKm, RULES.minKm, roundKm, 0.5)
    if (km === distanceKm) return { distanceKm, durationMin }
    return { distanceKm: km, durationMin: durationMin && Math.min(durationMin, roundMin((durationMin * km) / distanceKm) || 5) }
  }
  return { distanceKm, durationMin: durationMin && size(durationMin, RULES.minMin, roundMin, 5) }
}

/** An easier form of a hard session that is not a run. */
function easierSession(before: SessionValues, pain: boolean, week: number): Pick<PlanChange, 'after' | 'reason'> {
  const reason = pain ? 'You reported pain, so there is no hard session until the pain is gone.' : oneHardSession(week)
  if (before.type === 'strength') {
    const limit = 'Stop each set when 3 more repetitions are possible.'
    const text = before.description.replace(/[.\s]*$/, '.')
    return {
      after: {
        ...before,
        intensity: pain ? 'easy' : 'moderate',
        description: `${text} ${pain ? `${limit} Leave out each exercise that hurts.` : limit}`,
      },
      reason,
    }
  }
  const easy = { cycling: 'ride', swim: 'swim', walk: 'walk' }[before.type]
  if (!easy) return { after: { ...REST }, reason: `${reason} This day is a rest day.` }
  const after = { ...before, intensity: 'easy', description: `Easy ${easy} with low effort${pain ? ', only without pain' : ''}` }
  return { after, reason }
}
