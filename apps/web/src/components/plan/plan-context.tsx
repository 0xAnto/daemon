import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'
import { SessionDialog } from '@/components/plan/session-dialog'
import { allSessions } from '@/lib/plan'
import type { PlanSession, PlanView } from '@/types'

type Mode = 'details' | 'complete'

interface PlanContextValue {
  plan: PlanView
  openSession: (session: PlanSession, mode?: Mode) => void
  /** The sessions that a coach note is about. */
  marked: string[]
  setMarked: (sessionIds: string[]) => void
}

const PlanContext = createContext<PlanContextValue | null>(null)

/** Holds what the board, the coach notes and the session dialog share. */
export function PlanProvider({ plan, children }: { plan: PlanView; children: ReactNode }) {
  const [opened, setOpened] = useState<{ id: string; mode: Mode }>()
  const [marked, setMarked] = useState<string[]>([])
  const session = opened && allSessions(plan).find((s) => s.id === opened.id)

  const value = useMemo(
    () => ({
      plan,
      marked,
      setMarked,
      openSession: ({ id }: PlanSession, mode: Mode = 'details') => setOpened({ id, mode }),
    }),
    [plan, marked],
  )
  return (
    <PlanContext value={value}>
      {children}
      {session && (
        <SessionDialog
          key={session.id}
          plan={plan}
          session={session}
          isCompleting={opened.mode === 'complete'}
          onClose={() => setOpened(undefined)}
        />
      )}
    </PlanContext>
  )
}

export function usePlan() {
  const context = useContext(PlanContext)
  if (!context) throw new Error('usePlan must be used in a PlanProvider')
  return context
}
