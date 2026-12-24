import { Check, Info, PartyPopper } from 'lucide-react'
import { AskButton } from '@/components/coach/ask'
import { Logo } from '@/components/logo'
import { canComplete } from '@/components/plan/move-items'
import { usePlan } from '@/components/plan/plan-context'
import { askAbout } from '@/components/plan/week-board'
import { DoneOf, Effort, Status, TypeIcon, actualResult } from '@/components/session-parts'
import { Button } from '@/components/ui/button'
import { capitalize, formatDay, formatMinutes, formatNumber, parseDate, plural } from '@/lib/format'
import { allSessions, sessionSteps, sessionTargets, sessionTitle } from '@/lib/plan'
import type { PlanSession, PlanView } from '@/types'

/** "tomorrow", "in 3 days". */
function relativeDay(date: string, today: string): string {
  const days = Math.round((parseDate(date).getTime() - parseDate(today).getTime()) / 86_400_000)
  return new Intl.RelativeTimeFormat('en', { numeric: 'auto' }).format(days, 'day')
}

function heading(plan: PlanView, session: PlanSession, hasDue: boolean): string {
  if (session.date === plan.today) return session.status === 'done' ? 'Done today' : 'Session for today'
  const when = relativeDay(session.date, plan.today)
  if (plan.currentWeek < 1) return `Your plan has not started. First session ${when}`
  return hasDue ? `Next session, ${when}` : `Rest today. Next session ${when}`
}

function todaySessions(plan: PlanView) {
  const sessions = allSessions(plan).filter((s) => s.status !== 'rest')
  const due = sessions.filter((s) => s.date === plan.today)
  const next = sessions.find((s) => s.date > plan.today)
  return { due, next }
}

const lineLabel = (plan: PlanView, { date }: PlanSession) =>
  date === plan.today ? 'Today' : capitalize(relativeDay(date, plan.today))

/** The session of today, or the next one. */
export function TodayHero() {
  const { plan } = usePlan()
  const { due, next } = todaySessions(plan)
  const main = due.find((s) => s.status !== 'done') ?? due.at(-1) ?? next

  if (!main) return <PlanFinished />
  const others = [...due.filter((s) => s !== main), ...(next && next !== main && main.status === 'done' ? [next] : [])]
  return (
    <section aria-labelledby="today-session" className="flex flex-col rounded-xl bg-card shadow-xs ring-1 ring-foreground/10">
      <MainSession session={main} label={heading(plan, main, due.length > 0)} />
      {others.length > 0 && (
        <ul className="border-t">
          {others.map((session) => (
            <SessionLine key={session.id} session={session} label={lineLabel(plan, session)} />
          ))}
        </ul>
      )}
    </section>
  )
}

/** The sessions of today and the next one, in rows. */
export function TodayLines() {
  const { plan } = usePlan()
  const { due, next } = todaySessions(plan)
  const lines = next ? [...due, next] : due
  if (lines.length === 0) return <p>All sessions of the plan are over.</p>
  return (
    <ul className="-mx-(--card-spacing)">
      {lines.map((session) => (
        <SessionLine key={session.id} session={session} label={lineLabel(plan, session)} />
      ))}
    </ul>
  )
}

function MainSession({ session, label }: { session: PlanSession; label: string }) {
  const { plan, openSession } = usePlan()
  const { type, distanceKm, durationMin, intensity, description, status } = session
  const actual = actualResult(session)
  const title = sessionTitle(session)
  const steps = sessionSteps(description)

  return (
    <div className="flex flex-1 flex-col gap-4 p-5">
      <div className="flex items-start gap-4">
        <TypeIcon type={type} className="size-12 rounded-xl" />
        <div className="grid min-w-0 gap-0.5">
          <p className="flex flex-wrap items-center gap-x-1.5 text-sm text-muted-foreground">
            {status === 'done' && <Status status="done" className="text-foreground" />}
            {status === 'done' ? 'today' : label}
          </p>
          <h2 id="today-session" className="text-2xl leading-tight font-semibold text-balance">
            {title}
          </h2>
        </div>
      </div>
      {actual ? (
        <p className="flex flex-wrap gap-x-6 gap-y-1 text-lg text-muted-foreground">
          {actual.distanceKm && <span><DoneOf done={actual.distanceKm} planned={distanceKm ?? 0} unit="km" /></span>}
          {actual.durationMin && <span className="font-medium text-foreground">{formatMinutes(actual.durationMin)}</span>}
          {actual.pace && <span className="font-medium text-foreground">{actual.pace}</span>}
        </p>
      ) : (
        <p className="flex flex-wrap items-center gap-x-6 gap-y-1 text-lg font-medium">
          {distanceKm && <span>{formatNumber(distanceKm)} km</span>}
          {durationMin && <span>{formatMinutes(durationMin)}</span>}
          <Effort intensity={intensity} />
        </p>
      )}
      {steps && !actual ? (
        <ol className="grid gap-1 text-sm">
          {steps.slice(0, 4).map((step, i) => (
            <li key={i} className="flex gap-2">
              <span className="w-4 shrink-0 text-muted-foreground tabular-nums" aria-hidden>
                {i + 1}
              </span>
              {step}
            </li>
          ))}
          {steps.length > 4 && <li className="pl-6 text-muted-foreground">{plural(steps.length - 4, 'more step')}</li>}
        </ol>
      ) : (
        description.toLowerCase() !== title.toLowerCase() && <p className="line-clamp-3 text-sm text-pretty">{description}</p>
      )}
      <div className="mt-auto flex flex-wrap gap-2 pt-1">
        {canComplete(plan, session) && (
          <Button onClick={() => openSession(session, 'complete')}>
            <Check />
            Mark as done
          </Button>
        )}
        <Button variant="outline" onClick={() => openSession(session)}>
          <Info />
          Details
        </Button>
        <AskButton variant="ghost" prompt={askAbout(session)}>
          <Logo />
          Ask the coach
        </AskButton>
      </div>
    </div>
  )
}

function SessionLine({ session, label }: { session: PlanSession; label: string }) {
  const { openSession } = usePlan()
  return (
    <li className="relative flex items-center gap-3 px-[var(--card-spacing,--spacing(5))] py-2.5 text-sm hover:bg-muted/50">
      <TypeIcon type={session.type} className="size-8" />
      <div className="min-w-0 flex-1">
        <button
          type="button"
          className="max-w-full truncate font-medium after:absolute after:inset-0"
          onClick={() => openSession(session)}
        >
          {sessionTitle(session)}
        </button>
        <p className="text-muted-foreground">
          {[label, sessionTargets(session)].filter(Boolean).join(' · ')}
        </p>
      </div>
      {session.status === 'done' && <Status status="done" className="text-muted-foreground" />}
    </li>
  )
}

function PlanFinished() {
  const { plan } = usePlan()
  return (
    <section aria-labelledby="today-session" className="flex flex-col items-start gap-3 rounded-xl bg-card p-5 shadow-xs ring-1 ring-foreground/10">
      <PartyPopper className="size-6 text-done" aria-hidden />
      <div>
        <h2 id="today-session" className="text-2xl font-semibold">
          {plan.name} is over
        </h2>
        <p className="mt-1 text-muted-foreground">
          {plan.completed} of {plural(plan.planned, 'session')} done since {formatDay(plan.startDate)}.
        </p>
      </div>
      <AskButton variant="default" prompt={`I finished "${plan.name}". Make my next plan. My goal is `}>
        <Logo />
        Make the next plan
      </AskButton>
    </section>
  )
}
