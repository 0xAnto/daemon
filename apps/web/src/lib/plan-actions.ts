import { useSyncExternalStore } from 'react'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { DAYS, allSessions, planChange, sessionTitle, weekDates, type PlanChange } from '@/lib/plan'
import { getData, refresh, setData } from '@/lib/use-query'
import type { Day, PlanSession, PlanView } from '@/types'

const KEY = 'plan'
const CHANGE_MS = 15_000

let change: PlanChange | null = null
let timer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()

export function showChange(next: PlanChange | null) {
  clearTimeout(timer)
  change = next
  if (next) timer = setTimeout(() => showChange(null), CHANGE_MS)
  listeners.forEach((notify) => notify())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

/** The last change that did not come from the board. It goes away after some seconds. */
export const usePlanChange = () => useSyncExternalStore(subscribe, () => change)

/** Gets the plan after a change on the server, and shows what is different. */
export async function syncPlan(lead?: string) {
  const before = getData<PlanView | null>(KEY)
  if (before === undefined) return refresh(KEY)
  try {
    const after = await api.getPlan()
    setData(KEY, after)
    const change = planChange(before, after)
    showChange(change && { ...change, lead })
  } catch {
    refresh(KEY)
  }
}

function withMove(plan: PlanView, sessionId: string, toDay: Day): PlanView {
  return {
    ...plan,
    moves: { ...plan.moves, [sessionId]: [] },
    schedule: plan.schedule.map((week) => {
      if (!week.sessions.some((s) => s.id === sessionId)) return week
      const date = weekDates(week)[DAYS.indexOf(toDay)]
      const status = date < plan.today ? 'missed' : date === plan.today ? 'today' : 'upcoming'
      const sessions = week.sessions.map((s) => (s.id === sessionId ? { ...s, day: toDay, date, status } as const : s))
      return { ...week, sessions: sessions.sort((a, b) => a.date.localeCompare(b.date)) }
    }),
  }
}

let latestMove = 0

/** Shows the move at once. Goes back to the old plan if the server refuses it. */
export async function moveSession(plan: PlanView, session: PlanSession, toDay: Day, isUndo = false) {
  const move = ++latestMove
  const { id, day: fromDay } = session
  showChange(null)
  setData(KEY, withMove(plan, id, toDay))
  try {
    const next = await api.moveSession({ planId: plan.id, sessionId: id, fromDay, toDay })
    if (move === latestMove) setData(KEY, next)
    const name = sessionTitle(session)
    if (isUndo) {
      toast.success(`${name} is back on ${toDay}.`)
      return
    }
    const canUndo = next.moves[id]?.some((m) => m.day === fromDay)
    toast.success(`${name} moved to ${toDay}.`, {
      action: canUndo ? { label: 'Undo', onClick: () => undoMove(id, fromDay) } : undefined,
    })
  } catch (err) {
    if (move === latestMove) setData(KEY, plan)
    refresh(KEY)
    toast.error('The session did not move.', { description: (err as Error).message })
  }
}

export function undoMove(sessionId: string, day: Day) {
  const plan = getData<PlanView | null>(KEY)
  const session = plan && allSessions(plan).find((s) => s.id === sessionId)
  if (session) void moveSession(plan, session, day, true)
}

export interface SessionResult {
  durationMin?: number
  distanceKm?: number
  notes?: string
}

/** Rejects if the server refuses it. */
export async function completeSession(plan: PlanView, session: PlanSession, result: SessionResult) {
  const { plan: next, workoutId } = await api.completeSession({ planId: plan.id, sessionId: session.id, ...result })
  setData(KEY, next)
  refresh('workouts')
  const name = sessionTitle(session)
  toast.success(`${name} is done.`, { action: { label: 'Undo', onClick: () => void undoComplete(workoutId, name) } })
}

async function undoComplete(workoutId: string, name: string) {
  try {
    await api.deleteWorkout(workoutId)
    toast.success(`${name} is not done any more.`)
  } catch (err) {
    toast.error('Undo did not work.', { description: (err as Error).message })
  }
  refresh()
}
