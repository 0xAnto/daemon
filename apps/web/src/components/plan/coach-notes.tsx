import { useRef, type ReactNode } from 'react'
import { ArrowRight, ExternalLink, Info, ThumbsUp, TriangleAlert } from 'lucide-react'
import { cn } from 'cn'
import { AskButton } from '@/components/coach/ask'
import { Logo } from '@/components/logo'
import { usePlan } from '@/components/plan/plan-context'
import { Button } from '@/components/ui/button'
import { allSessions } from '@/lib/plan'
import { moveSession } from '@/lib/plan-actions'
import type { PlanInsight, SourceRef } from '@/types'

export const tones = {
  good: { Icon: ThumbsUp, className: 'text-done' },
  info: { Icon: Info, className: 'text-muted-foreground' },
  warning: { Icon: TriangleAlert, className: 'text-warning' },
}

interface CoachNotesProps {
  notes: PlanInsight[]
  /** Opens the week of a note, so that its sessions are on the board. */
  onShow?: (week: number) => void
  className?: string
  children?: ReactNode
}

export function CoachNotes({ notes, onShow, className, children }: CoachNotesProps) {
  if (notes.length === 0) return null
  return (
    <section
      aria-labelledby="coach-notes"
      className={cn('flex flex-col gap-1 rounded-xl bg-card p-2 pt-4 shadow-xs ring-1 ring-foreground/10', className)}
    >
      <h2 id="coach-notes" className="flex items-center gap-2 px-3 text-sm font-medium">
        <Logo className="size-4 text-done" />
        Coach notes
      </h2>
      <ul className="grid sm:grid-cols-[repeat(auto-fit,minmax(20rem,1fr))]">
        {notes.map((insight) => (
          <Note key={insight.id} insight={insight} onShow={onShow} />
        ))}
      </ul>
      {children}
    </section>
  )
}

function Note({ insight, onShow }: { insight: PlanInsight; onShow?: (week: number) => void }) {
  const { plan, setMarked } = usePlan()
  const { tone, title, detail, source, action, sessionIds, week } = insight
  const { Icon, className } = tones[tone] ?? tones.info
  const item = useRef<HTMLLIElement>(null)

  const runMove = (sessionId: string, toDay: Extract<typeof action, { type: 'move' }>['toDay']) => {
    const session = allSessions(plan).find((s) => s.id === sessionId)
    if (!session) return
    setMarked([])
    onShow?.(week)
    void moveSession(plan, session, toDay)
    // The note goes away with its button.
    document.getElementById('content')?.focus()
  }

  return (
    <li
      ref={item}
      className="flex gap-3 rounded-lg p-3 text-sm transition-colors focus-within:bg-muted/60 hover:bg-muted/60"
      onMouseEnter={() => setMarked(sessionIds)}
      onMouseLeave={() => setMarked([])}
      onFocus={() => setMarked(sessionIds)}
      onBlur={(e) => !item.current?.contains(e.relatedTarget as Node | null) && setMarked([])}
    >
      <Icon className={cn('mt-0.5 size-4 shrink-0', className)} aria-hidden />
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
        <h3 className="font-medium text-pretty">{title}</h3>
        <p className="text-pretty text-muted-foreground">{detail}</p>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
          {action?.type === 'move' && (
            <Button size="sm" variant="outline" className="h-auto py-1.5 text-left whitespace-normal" onClick={() => runMove(action.sessionId, action.toDay)}>
              <ArrowRight />
              {action.label}
            </Button>
          )}
          {action?.type === 'ask' && (
            <AskButton size="sm" className="h-auto py-1.5 text-left whitespace-normal" prompt={action.prompt}>
              {action.label}
            </AskButton>
          )}
          <SourceLink source={source} />
        </div>
      </div>
    </li>
  )
}

export function SourceLink({ source }: { source?: SourceRef }) {
  if (!source || !/^https?:\/\//.test(source.url)) return null
  return (
    <a
      href={source.url}
      target="_blank"
      rel="noreferrer"
      className="text-xs text-pretty text-muted-foreground underline underline-offset-4 hover:text-foreground"
    >
      {source.name}
      <ExternalLink className="ml-1 inline size-3" aria-hidden />
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  )
}
