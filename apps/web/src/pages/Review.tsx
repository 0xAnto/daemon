import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, CircleAlert, CircleCheck, Info, Undo2 } from 'lucide-react'
import { cn } from 'cn'
import { ChoiceGroup } from '@/components/choice-group'
import { AskButton } from '@/components/coach/ask'
import { Logo } from '@/components/logo'
import { ErrorState, LoadingState, Page } from '@/components/page'
import { ChangeList, WeekDistance } from '@/components/plan/change-list'
import { SourceLink, tones } from '@/components/plan/coach-notes'
import { Status, TypeIcon } from '@/components/session-parts'
import { Button } from '@/components/ui/button'
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { Spinner } from '@/components/ui/spinner'
import { api, type ApiError } from '@/lib/api'
import { formatDay, formatHeartRate, formatMinutes, formatNumber, formatPace, plural } from '@/lib/format'
import { sessionTargets, sessionTitle, weekRange } from '@/lib/plan'
import { decideReview, undoReview } from '@/lib/review-actions'
import { useQuery } from '@/lib/use-query'
import type { Feel, SessionValues, WeekFacts, WeekReview } from '@/types'

const feels: { value: Feel; label: string; detail: string }[] = [
  { value: 'easy', label: 'Easy', detail: 'I could do more' },
  { value: 'right', label: 'About right', detail: 'Hard work, but good' },
  { value: 'hard', label: 'Hard', detail: 'I was very tired' },
  { value: 'pain', label: 'Pain', detail: 'Something hurts' },
]

const card = 'rounded-xl bg-card p-4 shadow-xs ring-1 ring-foreground/10 sm:p-5'

export default function Review() {
  const week = Number(useParams().week)
  return <WeekPage key={week} week={week} />
}

function WeekPage({ week }: { week: number }) {
  const [feel, setFeel] = useState<Feel>()
  const { data, error, reload } = useQuery(`review:${week}:${feel ?? ''}`, () => api.getReview({ week, feel }))
  // The old review stays on the page while the review for a new answer loads.
  const last = useRef(data)
  if (data !== undefined) last.current = data
  const review = last.current

  return (
    <Page
      title={`Week ${week} review`}
      detail={review ? weekRange(review) : undefined}
      actions={
        <Button asChild variant="outline" size="sm">
          <Link to="/plan">
            <ArrowLeft />
            Plan
          </Link>
        </Button>
      }
    >
      {error && data === undefined && <ErrorState title="Could not load the review" error={error} onRetry={reload} />}
      {review === undefined && !error && <LoadingState className="h-40" />}
      {review === null && (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>No review for week {week}</EmptyTitle>
            <EmptyDescription>A review comes at the end of each week of your plan.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
      {review && (
        <WeekResult review={review} feel={feel ?? review.feel} onFeel={setFeel} isUpdating={data === undefined && !error} onReload={reload} />
      )}
    </Page>
  )
}

interface WeekResultProps {
  review: WeekReview
  feel?: Feel
  onFeel: (feel: Feel) => void
  isUpdating: boolean
  onReload: () => void
}

function WeekResult({ review, feel, onFeel, isUpdating, onReload }: WeekResultProps) {
  const isOpen = review.status === 'open'
  const [error, setError] = useState('')
  const alert = useRef<HTMLParagraphElement>(null)
  // The new review replaces the button that had the focus.
  useEffect(() => alert.current?.focus(), [error])
  const onError = ({ message, status }: ApiError) => {
    setError(status === 409 ? 'Your plan or your workouts changed after you opened this page. Look at the new review, then decide again.' : message)
    if (status === 409) onReload()
  }
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <div className="grid gap-3">
        <h2 className="text-2xl leading-tight font-semibold text-balance">{review.headline}</h2>
        {!isOpen && <Decision review={review} onUndo={() => setError('')} />}
      </div>
      <Facts review={review} />
      <Sessions review={review} />
      {isOpen && (
        <ChoiceGroup
          legend="How did the week feel?"
          options={feels}
          value={feel}
          onChange={(value) => {
            setError('')
            onFeel(value)
          }}
          className="grid-cols-2 sm:grid-cols-4"
        />
      )}
      <p role="status" className="sr-only">
        {isOpen && feel && !isUpdating && answerText(review, feel)}
      </p>
      <div className={cn('flex flex-col gap-6 transition-opacity', isUpdating && 'opacity-60')} aria-busy={isUpdating}>
        <Notes notes={review.notes} isPain={feel === 'pain'} />
        {error && (
          <p ref={alert} role="alert" tabIndex={-1} className="flex gap-3 rounded-xl p-4 text-sm ring-1 ring-destructive/50 outline-none">
            <CircleAlert className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
            {error}
          </p>
        )}
        <NextWeek
          key={[review.version, ...review.changes.map((c) => c.sessionId)].join()}
          review={review}
          feel={feel}
          isUpdating={isUpdating}
          onError={onError}
        />
      </div>
    </div>
  )
}

const answerText = ({ changes }: WeekReview, feel: Feel) =>
  [
    feel === 'pain' && 'Take care of the pain first.',
    changes.length > 0 ? `${plural(changes.length, 'change')} for the next week.` : 'The plan stays as it is.',
  ]
    .filter(Boolean)
    .join(' ')

function Decision({ review, onUndo }: { review: WeekReview; onUndo: () => void }) {
  const { status, feel, changes, nextWeek, canUndo } = review
  const next = nextWeek ? `week ${nextWeek.week}` : 'the plan'
  const text = {
    open: '',
    applied: `You applied ${plural(changes.length, 'change')} to ${next}.`,
    kept: `You kept ${next} as it was.`,
    expired: 'This review is closed. You can decide until the Wednesday after the week.',
  }[status]
  const Icon = status === 'expired' ? Info : CircleCheck
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <Icon className={cn('size-4 shrink-0', status === 'expired' ? 'text-muted-foreground' : 'text-done')} aria-hidden />
      <p className="flex-1">
        {text}
        {feel && <span className="text-muted-foreground"> Your answer: {feels.find((f) => f.value === feel)?.label}.</span>}
      </p>
      {canUndo && (
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            onUndo()
            document.getElementById('content')?.focus()
            void undoReview(review)
          }}
        >
          <Undo2 />
          Undo
        </Button>
      )}
    </div>
  )
}

function Facts({ review: { week, facts, previous, sessions } }: { review: WeekReview }) {
  // A ride that was planned in minutes adds real distance, but no planned distance.
  const isComparable = facts.plannedKm > 0 && sessions.every((s) => !s.actual?.distanceKm === !s.planned.distanceKm || !s.actual)
  const km = (value: number) => formatNumber(value)
  const rows: { label: string; read: (facts: WeekFacts) => string | false; of?: string | false }[] = [
    { label: 'Sessions', read: (f) => `${f.sessionsDone}`, of: `${facts.sessionsPlanned}` },
    {
      label: 'Distance',
      read: (f) => (f.plannedKm > 0 || f.doneKm > 0) && `${km(f.doneKm)} km`,
      of: isComparable && `${km(facts.plannedKm)} km`,
    },
    { label: 'Active time', read: (f) => formatMinutes(f.doneMin) },
    { label: 'Heart rate', read: (f) => Boolean(f.avgHr) && formatHeartRate(f.avgHr!) },
  ]
  return (
    <dl className={cn(card, 'grid grid-cols-2 gap-x-6 gap-y-4 sm:auto-cols-fr sm:grid-flow-col sm:grid-cols-none')}>
      {rows.map(({ label, read, of }) => {
        const value = read(facts)
        const before = previous && read(previous)
        if (!value) return null
        return (
          <div key={label} className="grid content-start gap-0.5">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="text-sm text-muted-foreground">
              <span className="text-xl leading-tight font-semibold text-foreground">{value}</span>
              {of && ` of ${of}`}
            </dd>
            {before && (
              <dd className="text-xs text-muted-foreground">
                Week {week - 1}: {before}
              </dd>
            )}
          </div>
        )
      })}
    </dl>
  )
}

function Sessions({ review }: { review: WeekReview }) {
  const sessions = review.sessions.filter((s) => s.status !== 'rest')
  if (sessions.length === 0) return null
  return (
    <section aria-labelledby="sessions" className="grid gap-3">
      <h2 id="sessions" className="text-base font-semibold">
        Your sessions
      </h2>
      <ul className="divide-y rounded-xl bg-card text-sm shadow-xs ring-1 ring-foreground/10">
        {sessions.map(({ id, date, status, planned, actual }) => (
          <li key={id} className="flex items-center gap-3 px-4 py-3">
            <TypeIcon type={planned.type} className={cn('size-8', status === 'missed' && 'opacity-60')} />
            <div className="grid min-w-0 flex-1 gap-x-4 sm:grid-cols-[1fr_1fr] sm:items-center">
              <div className="min-w-0">
                <h3 className="font-medium">{sessionTitle(planned)}</h3>
                <p className="text-muted-foreground tabular-nums">
                  {formatDay(date, { weekday: 'short', month: undefined, day: undefined })}
                  {sessionTargets(planned) && ` · ${sessionTargets(planned)} planned`}
                </p>
              </div>
              {actual && (
                <p className="tabular-nums">
                  <span className="sr-only">You did: </span>
                  {[
                    sessionTargets(actual),
                    actual.pacePerKm && formatPace(actual.pacePerKm, planned.type),
                    actual.avgHr && formatHeartRate(actual.avgHr),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              )}
            </div>
            <Status status={status} className="w-20" />
          </li>
        ))}
      </ul>
    </section>
  )
}

function Notes({ notes, isPain }: { notes: WeekReview['notes']; isPain: boolean }) {
  if (notes.length === 0) return null
  return (
    <section
      aria-labelledby="notes"
      className={cn(card, 'grid gap-3 text-sm', isPain && 'bg-warning/8 ring-2 ring-warning/60')}
    >
      <h2 id="notes" className="flex items-center gap-2 text-base font-semibold">
        {!isPain && <Logo className="size-4 text-done" />}
        {isPain ? 'Take care of the pain first' : 'What the coach sees'}
      </h2>
      <ul className="grid gap-3">
        {notes.map(({ tone, text, source }) => {
          const { Icon, className } = tones[tone] ?? tones.info
          return (
            <li key={text} className="flex gap-3">
              <Icon className={cn('mt-0.5 size-4 shrink-0', className)} aria-hidden />
              <div className="grid justify-items-start gap-1">
                <p className="max-w-prose text-pretty">{text}</p>
                <SourceLink source={source} />
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

interface NextWeekProps {
  review: WeekReview
  feel?: Feel
  isUpdating: boolean
  onError: (error: ApiError) => void
}

function NextWeek({ review, feel, isUpdating, onError }: NextWeekProps) {
  const navigate = useNavigate()
  const { week, status, nextWeek, changes } = review
  const isOpen = status === 'open'
  const hasChanges = changes.length > 0
  const isPain = feel === 'pain'
  const [selected, setSelected] = useState(() => changes.map((c) => c.sessionId))
  const [isSaving, setIsSaving] = useState(false)
  if (!nextWeek && !isOpen) return null

  const newKm = changes
    .filter((c) => selected.includes(c.sessionId))
    .reduce((sum, { before, after }) => sum + kmOf(after) - kmOf(before), nextWeek?.plannedKm ?? 0)

  const decide = async (sessionIds?: string[]) => {
    setIsSaving(true)
    try {
      await decideReview(review, feel, sessionIds)
      navigate(sessionIds ? '/plan' : '/')
      document.getElementById('content')?.focus()
    } catch (err) {
      setIsSaving(false)
      onError(err as ApiError)
    }
  }

  return (
    <section aria-labelledby="next-week" className="grid gap-3">
      <div>
        <h2 id="next-week" className="text-base font-semibold">
          {nextWeek ? `Week ${nextWeek.week}${nextWeek.focus && `: ${nextWeek.focus}`}` : 'This was the last week'}
        </h2>
        {nextWeek && hasChanges && <WeekDistance label="Distance" before={nextWeek.plannedKm} after={isOpen ? newKm : nextWeek.newKm} />}
      </div>
      {hasChanges ? (
        <ChangeList
          changes={changes}
          selected={selected}
          onToggle={
            isOpen
              ? (id) => setSelected((old) => (old.includes(id) ? old.filter((s) => s !== id) : [...old, id]))
              : undefined
          }
        />
      ) : (
        isOpen && (
          <p className="flex gap-3 rounded-xl bg-card p-4 text-sm shadow-xs ring-1 ring-foreground/10">
            {isPain ? (
              <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
            ) : (
              <CircleCheck className="mt-0.5 size-4 shrink-0 text-done" aria-hidden />
            )}
            {isPain
              ? 'There is no change to suggest here. Do not do a session that hurts, and tell the coach about the pain.'
              : nextWeek
                ? 'Nothing to change. The next week is good as it is.'
                : 'You reached the end of the plan. Well done.'}
          </p>
        )
      )}
      {isOpen && (
        <div className="flex flex-wrap items-center gap-2 pt-1 max-sm:*:data-[slot=button]:w-full">
          {hasChanges && (
            <Button disabled={isSaving || isUpdating || selected.length === 0} onClick={() => decide(selected)}>
              {isSaving && <Spinner />}
              Apply {plural(selected.length, 'change')}
            </Button>
          )}
          <Button variant={hasChanges ? 'outline' : 'default'} disabled={isSaving || isUpdating} onClick={() => decide()}>
            {nextWeek ? 'Keep the plan' : 'Close the review'}
          </Button>
          {(hasChanges || isPain) && (
            <AskButton variant="ghost" prompt={coachPrompt(week, nextWeek?.week, feel)}>
              <Logo />
              Talk to the coach
            </AskButton>
          )}
        </div>
      )}
    </section>
  )
}

const kmOf = ({ type, distanceKm = 0 }: SessionValues) => (type === 'rest' ? 0 : distanceKm)

function coachPrompt(week: number, nextWeek = week + 1, feel?: Feel): string {
  if (feel === 'pain') return `I have pain after week ${week}. Help me change week ${nextWeek}. The pain is `
  return `About my week ${week} review and the changes for week ${nextWeek}: `
}
