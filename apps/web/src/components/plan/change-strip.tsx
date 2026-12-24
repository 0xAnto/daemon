import { useEffect, useRef } from 'react'
import { Undo2, X } from 'lucide-react'
import { Logo } from '@/components/logo'
import { usePlan } from '@/components/plan/plan-context'
import { Button } from '@/components/ui/button'
import { showChange, undoMove, usePlanChange } from '@/lib/plan-actions'
import { prefersReducedMotion } from '@/lib/use-media'

/** Tells what the coach changed on the board below. */
export function ChangeStrip() {
  const { plan } = usePlan()
  const change = usePlanChange()
  const [sessionId] = change?.sessionIds ?? []
  const { movedFrom } = change ?? {}
  const strip = useRef<HTMLDivElement>(null)

  // The strip is in the section of the board. Show all of the section.
  useEffect(() => {
    if (change) strip.current?.parentElement?.scrollIntoView({ block: 'nearest', behavior: prefersReducedMotion() ? 'instant' : 'smooth' })
  }, [change])

  const canUndo = movedFrom && plan.moves[sessionId]?.some((m) => m.day === movedFrom)

  return (
    <div ref={strip} role="status">
      {change && (
        <div className="flex animate-in items-center gap-2.5 rounded-lg py-1 pr-1 pl-3 text-sm ring-2 ring-done duration-300 fade-in-0 slide-in-from-top-2">
          <Logo className="size-4 shrink-0" />
          <p className="min-w-0 flex-1 py-1">
            <span className="font-medium">Your coach changed this. </span>
            {change.text}
          </p>
          {canUndo && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                undoMove(sessionId, movedFrom)
                requestAnimationFrame(() => document.getElementById(`session-${sessionId}`)?.focus())
              }}
            >
              <Undo2 />
              Undo
            </Button>
          )}
          <Button variant="ghost" size="icon-sm" aria-label="Hide this message" onClick={() => showChange(null)}>
            <X />
          </Button>
        </div>
      )}
    </div>
  )
}
