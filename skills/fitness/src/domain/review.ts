import { addDays, mondayOf } from './dates'
import { locateSession, sessionType, type PlanRow } from './plan'
import {
  REST,
  hasAmounts,
  minutesFor,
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
  /** After a week that a review made shorter, the running rises by 25% at most. A larger step is "a big step up" on the Plan page. */
  stepUp: 1.25,
  minFactorAfterCut: 0.25,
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
/** A race or a time trial at the end of a phrase or before its place, distance, or day. */
const RACE_WORDS = /^(.*?)\b(?:race(?:[\s-]day)?|time[\s-]trial|parkrun)(?=$|\s+(?:in|at|on|with|of|through|around|over|and|the|your|a|\d))/i
/** Words before "race" that make it a training run, for example "long run on the race course" or "shakeout before the race". */
const TRAINING_WORDS = /\b(?:before|after|until|for|like|as|during|not?|skip|practi[cs]e|rehears\w*|simulat\w*|prepar\w*|mock|test|long|easy|recovery|shakeout|tempo|threshold|intervals?|jog|training)\b/i

type Unit = 'km' | 'min' | 'runs'

const sum = (values: (number | undefined)[]) => Math.round(values.reduce<number>((total, v) => total + (v ?? 0), 0) * 10) / 10
const training = (week: PlanViewWeek) => week.sessions.filter((s) => s.type !== 'rest')
const runsOf = (week: PlanViewWeek) => week.sessions.filter((s) => s.type === 'run')
const canChange = (s: PlanViewSession) => s.status === 'today' || s.status === 'upcoming'
const isRace = (s: PlanViewSession) =>
  s.intensity !== 'easy' &&
  s.description.split(/[,.;:!()]| [-–—] /).some((phrase) => {
    const race = RACE_WORDS.exec(phrase.trim())
    return !!race && !TRAINING_WORDS.test(race[1])
  })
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
function longRun(sessions: PlanViewSession[]): PlanViewSession | undefined {
  const runs = sessions.filter((s) => s.type === 'run' && !isRace(s))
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
    }) ?? (status === 'open' && next ? suggestChanges(row.data, week, next, next.week === view.weeks, workouts, today, feel) : [])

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
  const actual = weekRuns(week, workouts)
  const unit = runs.length ? commonUnit(runs, actual) : 'runs'
  const amount =
    unit === 'runs'
      ? ''
      : ` and ran ${sum(actual.map((w) => doneIn(w, unit)))} of ${sum(runs.map((s) => plannedIn(s, unit)))} ${unit}`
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
  if (feel !== 'pain' && sessions.some((s) => s.status === 'today')) {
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

/** The week before a review or adjust_week changed it. */
interface Earlier {
  sessions: PlanViewSession[]
  /** A review made the running of this week shorter. */
  reduced: boolean
  afterPain: boolean
}

function earlierPlan(data: Record<string, any>, week: PlanViewWeek): Earlier {
  const review = (data.reviews as Record<string, StoredReview> | undefined)?.[week.week - 1]
  const applied = review?.status === 'applied' ? review.changes : []
  const first = new Map<string, SessionValues>([
    ...Object.entries((data.adjusted ?? {}) as Record<string, SessionValues>),
    ...applied.map((c) => [c.sessionId, c.before] as const),
  ])
  const size = (v: { type: string; distanceKm?: number; durationMin?: number }) => (v.type === 'run' ? (v.distanceKm ?? v.durationMin ?? 0) : 0)
  const now = new Map(week.sessions.map((s) => [s.id, s]))
  return {
    sessions: week.sessions.map((s) => {
      const v = first.get(s.id)
      return v
        ? { ...s, type: v.type, description: v.description, distanceKm: v.distanceKm, durationMin: v.durationMin, intensity: v.intensity }
        : s
    }),
    reduced: applied.some((c) => now.has(c.sessionId) && size(now.get(c.sessionId)!) < size(c.before)),
    afterPain: review?.feel === 'pain' && applied.length > 0,
  }
}

/** True if the plan starts in the middle of this week, so that some of its sessions are not there. */
function isShortWeek(data: Record<string, any>, week: PlanViewWeek): boolean {
  const at = locateSession(data, week.sessions[0].id)
  return !!at && data.schedule[at.week].sessions.length > week.sessions.length
}

interface VolumeCut {
  factor: number
  reason: string
}

function suggestChanges(
  data: Record<string, any>,
  week: PlanViewWeek,
  next: PlanViewWeek,
  isLastWeek: boolean,
  workouts: Workout[],
  today: string,
  feel: Feel | undefined,
): PlanChange[] {
  const pain = feel === 'pain'
  const earlier = earlierPlan(data, week)
  const minFactor = earlier.reduced ? RULES.minFactorAfterCut : RULES.minFactor
  const runs = runsOf(week)
  const nextRuns = runsOf(next).filter((s) => !isRace(s))
  const actual = weekRuns(week, workouts)
  let unit = commonUnit([...runs, ...nextRuns], actual)
  const total = (sessions: PlanViewSession[]) => sum(sessions.map((s) => plannedIn(s, unit)))
  // A run of today is not missed yet.
  let real = sum(actual.map((w) => doneIn(w, unit)))
  let done = real + total(runs.filter((s) => s.status === 'today'))
  if (earlier.reduced && unit === 'runs') {
    // The log has no common unit. Each run that the user did counts as planned, so that the next step has a base.
    const share = Math.min(done / Math.max(runs.length, 1), 1)
    unit = commonUnit([...runs, ...nextRuns], [])
    done = real = Math.round(total(runs) * share * 10) / 10
  }
  const planned = total(runs)
  const nextPlanned = total(nextRuns)
  const hasRace = next.sessions.some(isRace)
  const lighter = hasRace || nextPlanned <= planned * RULES.lighter
  const taper = hasRace || (isLastWeek && lighter)

  const ease =
    pain || earlier.afterPain
      ? new Set(next.sessions.filter((s) => canChange(s) && (pain ? strains(s) : isHard(s) && !isRace(s))).map((s) => s.id))
      : feel === 'hard' && !taper
        ? hardSessionsToEase(next)
        : new Set<string>()
  const easeReason = pain
    ? 'You reported pain, so this session is lighter until the pain is gone.'
    : earlier.afterPain
      ? `Week ${week.week} was easier because of pain. The distance comes back first, and the hard sessions later.`
      : `Week ${week.week} felt hard, so this session is easier.`
  const long = longRunLimit(week, next, earlier, workouts, today)
  /** A run that stays as it is, because its text and its distance belong together. */
  const isFixed = (s: PlanViewSession) =>
    !canChange(s) ||
    (!pain && (isRace(s) || (hasAmounts(s.description) && (/\bwalk/i.test(s.description) || (isHard(s) && !ease.has(s.id))))))

  const cut = volumeCut()

  return next.sessions.flatMap((s): PlanChange[] => {
    if (!canChange(s)) return []
    const before = sessionValues(s)
    const change = s.type === 'run' ? changedRun(s, before) : ease.has(s.id) ? easierSession(before, pain, easeReason) : null
    if (!change || sameValues(before, change.after)) return []
    return [{ sessionId: s.id, day: s.day, date: s.date, before, ...change }]
  })

  function volumeCut(): VolumeCut | null {
    if (pain) {
      const again = earlier.reduced && nextPlanned ? done / nextPlanned : 1
      return { factor: Math.max(Math.min(RULES.painFactor, again), minFactor), reason: '' }
    }
    const short = isShortWeek(data, week)
    if (!nextPlanned || (!planned && !earlier.reduced)) return null
    const targets: { target: number; reason: string }[] = []

    if (earlier.reduced) {
      const missed = oneEasyMiss(runs)
      targets.push({
        target: (done + (missed ? plannedIn(missed, unit)! : 0)) * RULES.stepUp,
        reason: `Week ${week.week} was a reduced week. Weekly volume should rise in small steps from your real level.`,
      })
    } else if (!lighter) {
      const before = earlier.sessions.filter((s) => s.type === 'run')
      const full = before.every((s) => plannedIn(s, unit)) ? Math.max(total(before), planned) : planned
      const missed = oneEasyMiss(before)
      if (done < (full - (missed ? plannedIn(missed, unit)! : 0)) * RULES.lowShare) {
        // The first week of a plan can be short, so there the done share of the next week counts.
        const base = short ? (nextPlanned * done) / full : done
        const weekBefore = runsBetween(workouts, addDays(week.startDate, -7), addDays(week.startDate, -1))
        const doneBefore = sum(weekBefore.map((w) => doneIn(w, unit)))
        const amount =
          full > planned
            ? `did ${real} ${unit} of running in week ${week.week}, and the plan before the changes had ${full} ${unit}`
            : unit === 'runs'
              ? `did ${real} of ${plural(planned, 'run')} in week ${week.week}`
              : `ran ${real} of ${planned} ${unit} in week ${week.week}`
        targets.push({
          // One bad week does not remove the fitness of the week before.
          target: (base + Math.max(base, doneBefore)) / 2,
          reason: `You ${amount}. Weekly volume should rise in small steps from your real level.`,
        })
      }
    }
    if (feel === 'hard' && !lighter) {
      targets.push({
        target: (short ? nextPlanned * Math.min(done / planned, 1) : done) * RULES.hardFactor,
        reason: `Week ${week.week} felt hard. A higher effort than usual is a sign to hold or reduce the volume.`,
      })
    }
    const lowest = targets.sort((a, b) => a.target - b.target)[0]
    if (!lowest || lowest.target >= nextPlanned * (earlier.reduced ? 1 : RULES.minCut)) return null
    const free = total(nextRuns.filter((s) => !isFixed(s)))
    if (!free) return null
    const factor = (lowest.target - (nextPlanned - free)) / free
    return { factor: Math.min(Math.max(factor, minFactor), 1), reason: lowest.reason }
  }

  /** The missed or skipped run, if it is the only one and not a hard or long run. */
  function oneEasyMiss(planBefore: PlanViewSession[]): PlanViewSession | null {
    const missed = planBefore.filter((s) => s.status === 'missed' || s.status === 'rest')
    return missed.length === 1 && !isHard(missed[0]) && missed[0].id !== longRun(earlier.sessions)?.id ? missed[0] : null
  }

  function changedRun(s: PlanViewSession, before: SessionValues): Pick<PlanChange, 'after' | 'reason' | 'source'> | null {
    const limit = long?.sessionId === s.id && !isRace(s) && !/\bwalk/i.test(s.description) ? long : null
    const eased = ease.has(s.id)
    if (isFixed(s) && !limit) return null

    const factor = isFixed(s) ? 1 : (cut?.factor ?? 1)
    const scaled = resize(before, factor, Infinity, minFactor)
    const amounts = limit ? resize(before, factor, limit.max, minFactor) : scaled
    const shorter = amounts.distanceKm !== before.distanceKm || amounts.durationMin !== before.durationMin
    const limited = amounts.distanceKm !== scaled.distanceKm || amounts.durationMin !== scaled.durationMin

    if (pain) {
      return {
        after: { ...before, ...amounts, ...PAIN_RUN },
        reason: isRace(s)
          ? 'You reported pain. Do not race with pain. If the pain is gone before this day, you can keep the race.'
          : 'You reported pain. Run only if the pain is gone, and keep it easy.',
      }
    }
    if (!shorter && !eased) return null
    const isLong = longRun(next.sessions)?.id === s.id
    const after = { ...before, ...amounts, ...((eased || hasAmounts(before.description)) && easyRun(isLong)) }
    if (eased) return { after, reason: easeReason }
    if (limited) return { after, reason: limit!.reason }
    return { after, reason: cut!.reason, source: VOLUME_SOURCE }
  }
}

const PAIN_RUN = { description: 'Easy run or walk, only without pain. Stop if the pain comes back.', intensity: 'easy' }

const easyRun = (long: boolean) => ({
  description: `${long ? 'Long easy' : 'Easy'} run at a pace that lets you talk in full sentences`,
  intensity: 'easy',
})

/** With pain, a session without an intensity can also be too much. */
const strains = (s: PlanViewSession) =>
  s.type === 'hiit' || isHard(s) || (['strength', 'other', 'cycling', 'swim'].includes(s.type) && s.intensity !== 'easy')

/** All hard sessions but one: a race, a hard session that is done, or the first hard run. */
function hardSessionsToEase(next: PlanViewWeek): Set<string> {
  const hard = next.sessions.filter((s) => s.type !== 'rest' && isHard(s))
  const open = hard.filter(canChange)
  const keep = hard.find((s) => s.status === 'done' || isRace(s)) ?? open.find((s) => s.type === 'run') ?? open[0]
  return new Set(open.filter((s) => s !== keep && !isRace(s)).map((s) => s.id))
}

/** The longest next long run that is a small step, if the user did not do the last long run or if a review made it shorter. */
function longRunLimit(
  week: PlanViewWeek,
  next: PlanViewWeek,
  earlier: Earlier,
  workouts: Workout[],
  today: string,
): { sessionId: string; max: number; reason: string } | null {
  const session = longRun(next.sessions)
  const unit: Unit | null = session?.distanceKm ? 'km' : session?.durationMin ? 'min' : null
  if (!session || !unit) return null
  const { days, ratio, done } = RULES.longRun
  // A run without a value in this unit can be the longest one, so then there is no limit.
  const longest = (runs: Workout[]) => (runs.every((w) => doneIn(w, unit)) ? Math.max(0, ...runs.map((w) => doneIn(w, unit)!)) : null)
  const limit = (from: number, step: number, reason: string) => {
    const max = from && Math.max(from * step, from + RULES.longRun[unit === 'km' ? 'km' : 'min'])
    return max < plannedIn(session, unit)! ? { sessionId: session.id, max, reason } : null
  }

  const thisWeek = longest(weekRuns(week, workouts))
  if (thisWeek === null) return null
  if (earlier.reduced) {
    const pending = runsOf(week).filter((s) => s.status === 'today').map((s) => plannedIn(s, unit) ?? 0)
    const reason = `Week ${week.week} was a reduced week, so the long run comes back in steps.`
    return limit(Math.max(thisWeek, ...pending), RULES.stepUp, reason)
  }

  const last = longRun(earlier.sessions)
  if (!last || last.status === 'today') return null
  const target = plannedIn(last, unit)
  if (target ? thisWeek >= target * done : last.status === 'done') return null
  const recent = longest(runsBetween(workouts, addDays(today, 1 - days), today))
  if (recent === null) return null
  return limit(
    recent,
    ratio,
    recent
      ? `You did not do the full long run in week ${week.week}. Your longest run of the last 4 weeks is ${recent} ${unit}, so this long run is shorter than planned.`
      : `You did not do the long run in week ${week.week}, and the log has no run in the last 4 weeks.`,
  )
}

/** Smaller amounts, never larger, and never a faster pace. */
function resize(v: SessionValues, factor: number, max: number, minFactor: number): Pick<SessionValues, 'distanceKm' | 'durationMin'> {
  const { distanceKm, durationMin } = v
  const size = (from: number, min: number, round: (n: number) => number, step: number) => {
    const scaled = factor < 1 ? round(Math.max(from * factor, Math.min(from, min))) : from
    const limited = scaled > max ? Math.max(Math.floor(max / step) * step, round(from * minFactor)) : scaled
    return Math.min(from, limited)
  }
  if (distanceKm) {
    const km = size(distanceKm, RULES.minKm, roundKm, 0.5)
    if (km === distanceKm) return { distanceKm, durationMin }
    return { distanceKm: km, durationMin: durationMin && Math.min(durationMin, minutesFor(v, km)) }
  }
  return { distanceKm, durationMin: durationMin && size(durationMin, RULES.minMin, roundMin, 5) }
}

/** An easier form of a session that is not a run. */
function easierSession(before: SessionValues, pain: boolean, reason: string): Pick<PlanChange, 'after' | 'reason'> {
  if (before.type === 'strength') {
    const limit = 'Stop each set when 3 more repetitions are possible.'
    const description = pain
      ? `Light strength session. Leave out each exercise that hurts. ${limit}`
      : `${before.description.replace(/[.\s]*$/, '.')} ${limit}`
    return { after: { ...before, intensity: pain ? 'easy' : 'moderate', description }, reason }
  }
  const easy = { cycling: 'ride', swim: 'swim', walk: 'walk' }[before.type]
  if (!easy) return { after: { ...REST }, reason: `${reason} This day is a rest day.` }
  const after = { ...before, intensity: 'easy', description: `Easy ${easy} with low effort${pain ? ', only without pain' : ''}` }
  return { after, reason }
}
