import { useRef, useState } from 'react'
import { CalendarClock, Check } from 'lucide-react'
import { AskButton } from '@/components/coach/ask'
import { Logo } from '@/components/logo'
import { MoveItems, canComplete } from '@/components/plan/move-items'
import { askAbout } from '@/components/plan/week-board'
import { Effort, Status, TypeIcon, actualResult } from '@/components/session-parts'
import { Splits } from '@/components/splits'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { capitalize, formatDay, formatHeartRate, formatMinutes, formatNumber } from '@/lib/format'
import { isCardio, sessionSteps, sessionTitle } from '@/lib/plan'
import { completeSession } from '@/lib/plan-actions'
import { useReturnFocus } from '@/lib/use-return-focus'
import type { PlanSession, PlanView } from '@/types'

interface SessionDialogProps {
  plan: PlanView
  session: PlanSession
  /** Shows the form for the result at once. */
  isCompleting: boolean
  onClose: () => void
}

export function SessionDialog({ plan, session, isCompleting, onClose }: SessionDialogProps) {
  const returnFocus = useReturnFocus()
  const [isForm, setIsForm] = useState(isCompleting)
  const isAsking = useRef(false)
  const steps = sessionSteps(session.description)
  const actual = actualResult(session)
  const isDone = session.status === 'done'

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        {...returnFocus}
        onCloseAutoFocus={(e) => {
          // The composer of the coach has the focus.
          if (isAsking.current) e.preventDefault()
          else returnFocus.onCloseAutoFocus(e)
        }}
        className="max-h-[calc(100dvh-2rem)] gap-5 overflow-y-auto sm:max-w-lg"
      >
        <DialogHeader className="flex-row items-center gap-3 pr-8">
          <TypeIcon type={session.type} className="size-11" />
          <div className="grid min-w-0 gap-1">
            <DialogTitle className="text-lg leading-tight font-semibold">{sessionTitle(session)}</DialogTitle>
            <DialogDescription className="flex flex-wrap items-center gap-x-2">
              {capitalize(session.type)} · {formatDay(session.date, { weekday: 'long' })}
              {session.status !== 'upcoming' && <Status status={session.status} className="text-foreground" />}
            </DialogDescription>
          </div>
        </DialogHeader>

        {isForm ? (
          <ResultForm plan={plan} session={session} onClose={onClose} />
        ) : (
          <>
            <Targets session={session} />
            {actual && actual.exercises.length > 0 && (
              <section className="grid gap-1.5">
                <h3 className="font-medium">What you did</h3>
                <ul className="divide-y rounded-lg border">
                  {actual.exercises.map((exercise) => (
                    <li key={exercise} className="px-3 py-2 tabular-nums">
                      {exercise}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {actual?.splits && actual.splits.length > 1 && (
              <section className="grid gap-1.5">
                <h3 className="font-medium">Splits</h3>
                <Splits splits={actual.splits} />
              </section>
            )}
            {session.description && (
              <section className="grid gap-1.5">
                <h3 className="font-medium">{isDone ? 'What was planned' : 'What to do'}</h3>
                {steps ? (
                  <ol className="grid gap-2">
                    {steps.map((step, i) => (
                      <li key={i} className="flex gap-2.5">
                        <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium tabular-nums" aria-hidden>
                          {i + 1}
                        </span>
                        <span className="text-pretty">{step}</span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="whitespace-pre-line text-pretty">{session.description}</p>
                )}
              </section>
            )}
            <div className="flex flex-wrap gap-2 border-t pt-4">
              {canComplete(plan, session) && (
                <Button onClick={() => setIsForm(true)}>
                  <Check />
                  Mark as done
                </Button>
              )}
              {plan.moves[session.id]?.length > 0 && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline">
                      <CalendarClock />
                      Move
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-64">
                    <MoveItems plan={plan} session={session} />
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
              <AskButton
                prompt={askAbout(session)}
                onClick={() => {
                  isAsking.current = true
                  onClose()
                }}
              >
                <Logo />
                Ask the coach
              </AskButton>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

/** Planned values, and next to them the actual values of a done session. */
function Targets({ session }: { session: PlanSession }) {
  const { distanceKm, durationMin, intensity } = session
  const actual = actualResult(session)
  const km = (value?: number) => value && `${formatNumber(value, 2)} km`
  const rows = [
    { label: 'Distance', planned: km(distanceKm), done: km(actual?.distanceKm) },
    { label: 'Time', planned: durationMin && formatMinutes(durationMin), done: actual?.durationMin && formatMinutes(actual.durationMin) },
    { label: 'Pace', planned: undefined, done: actual?.pace },
    {
      label: 'Heart rate',
      planned: undefined,
      done: actual?.avgHr && [formatHeartRate(actual.avgHr), actual.maxHr && `highest ${Math.round(actual.maxHr)}`].filter(Boolean).join(', '),
    },
    { label: 'Climb', planned: undefined, done: actual?.elevationM && `${formatNumber(actual.elevationM, 0)} m` },
  ].filter((row) => row.planned || row.done)

  if (!actual) {
    if (rows.length === 0 && !intensity) return null
    return (
      <dl className="flex flex-wrap gap-x-8 gap-y-2 rounded-lg bg-muted/60 px-4 py-3">
        {rows.map(({ label, planned }) => (
          <Fact key={label} label={label}>
            {planned}
          </Fact>
        ))}
        {intensity && (
          <Fact label="Effort">
            <Effort intensity={intensity} />
          </Fact>
        )}
      </dl>
    )
  }
  if (rows.length === 0) return null
  return (
    <table className="w-full tabular-nums">
      <thead className="text-left text-xs text-muted-foreground">
        <tr>
          <td />
          <th className="py-1 font-normal">Planned</th>
          <th className="py-1 font-normal">Actual</th>
        </tr>
      </thead>
      <tbody className="divide-y border-y">
        {rows.map(({ label, planned, done }) => (
          <tr key={label}>
            <th className="py-2 text-left font-normal text-muted-foreground">{label}</th>
            <td>{planned || '–'}</td>
            <td className="font-medium">{done || '–'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col-reverse">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  )
}

function ResultForm({ plan, session, onClose }: { plan: PlanView; session: PlanSession; onClose: () => void }) {
  const [error, setError] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const hasDistance = isCardio(session)

  const save = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const number = (name: string) => Number(form.get(name)) || undefined
    const result = {
      durationMin: number('duration'),
      distanceKm: number('distance'),
      notes: String(form.get('notes')).trim() || undefined,
    }
    if (hasDistance && !result.durationMin && !result.distanceKm) return setError('Give a distance or a time.')
    setIsSaving(true)
    setError('')
    try {
      await completeSession(plan, session, result)
      onClose()
    } catch (err) {
      setError((err as Error).message)
      setIsSaving(false)
    }
  }

  return (
    <form onSubmit={save} className="grid gap-4">
      <p className="text-muted-foreground">The values come from the plan. Change them to what you did.</p>
      <div className="grid grid-cols-2 gap-3">
        {hasDistance && (
          <Field label="Distance (km)">
            <Input name="distance" type="number" inputMode="decimal" min={0} step="any" defaultValue={session.distanceKm} autoFocus />
          </Field>
        )}
        <Field label="Time (min)">
          <Input name="duration" type="number" inputMode="decimal" min={0} step="any" defaultValue={session.durationMin} autoFocus={!hasDistance} />
        </Field>
      </div>
      <Field label="Notes (optional)">
        <Textarea name="notes" rows={2} placeholder="How was it?" />
      </Field>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={isSaving}>
          <Check />
          Save as done
        </Button>
      </div>
    </form>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-1.5">
      <span className="font-medium">{label}</span>
      {children}
    </label>
  )
}
