import type { Approval, Source } from '@daemon/shared'

export type { AgentRun, Approval, MessageMetadata, RunStep, Source, StreamChunk, UIMutation } from '@daemon/shared'

export interface UISchema {
  version: '1.0'
  mode: string
  layout: LayoutNode
}

export interface LayoutNode {
  type: 'stack' | 'row' | 'tabs' | 'grid' | 'split'
  children: (ComponentNode | LayoutNode)[]
  props?: Record<string, unknown>
}

export interface ComponentNode {
  id: string
  component: string
  props?: Record<string, unknown>
}

export interface ToolCall {
  id: string
  name: string
  status: 'running' | 'done' | 'failed' | 'waiting'
  /** Partial JSON text while the call streams, then the parsed value. */
  args?: unknown
  result?: unknown
}

/** `stale` means that the server had resolved the request before this decision. */
export interface ApprovalItem extends Omit<Approval, 'status'> {
  status: Approval['status'] | 'working' | 'stale'
  error?: string
}

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  status: 'streaming' | 'done' | 'stopped' | 'error'
  error?: string
  toolCalls: ToolCall[]
  sources: Source[]
  approvals: ApprovalItem[]
  runId?: string
  createdAt: string
}

export interface ProfileFact {
  id: string
  category: string
  key: string
  value: string
  confidence: number
  source: string
}

export interface Episode {
  id: string
  type: string
  content: string
  createdAt: string
}

export interface Session {
  session_id: string
  title: string | null
  last_message_at: string
  first_message: string | null
}

export interface ExerciseSets {
  name: string
  sets: { reps: number; weight_kg?: number }[]
}

export interface WorkoutRecord {
  id: string
  data: {
    type: string
    duration_min?: number
    distance_km?: number
    pace_per_km?: string
    notes?: string
    date?: string
    /** Old rows have plain strings. */
    exercises?: (string | ExerciseSets)[]
  }
  createdAt: string
}

export type SessionStatus = 'done' | 'missed' | 'today' | 'upcoming' | 'rest'

export type Day = 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday' | 'Sunday'

export interface PlanSession {
  /** Stays the same when the day changes. */
  id: string
  date: string
  day: Day
  type: string
  description: string
  durationMin?: number
  distanceKm?: number
  intensity?: string
  status: SessionStatus
  /** The result of a done session. */
  workout?: { id: string; durationMin?: number; distanceKm?: number; pacePerKm?: string; exercises: string[] }
}

export interface WeekLoad {
  sessions: number
  done: number
  plannedKm: number
  doneKm: number
  /** Only from sessions with a planned duration. */
  plannedMin: number
  doneMin: number
}

export interface PlanWeek {
  week: number
  focus: string
  /** Monday. */
  startDate: string
  sessions: PlanSession[]
  load: WeekLoad
}

export interface PlanMove {
  day: Day
  date: string
  warnings: string[]
  best?: true
}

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
    | { type: 'move'; sessionId: string; toDay: Day; label: string }
    | { type: 'ask'; prompt: string; label: string }
}

export interface PlanView {
  id: string
  name: string
  goal: string
  weeks: number
  startDate: string
  notes?: string
  today: string
  /** 0 before the start, weeks + 1 after the end. */
  currentWeek: number
  completed: number
  planned: number
  schedule: PlanWeek[]
  /** The legal other days for each session that can move. */
  moves: Record<string, PlanMove[]>
  insights: PlanInsight[]
}

export interface LiftHistory {
  exercise: string
  best: { e1rmKg?: number; weightKg?: number; reps: number; date: string }
  history: { date: string; e1rmKg?: number; topWeightKg?: number; topReps: number; volumeKg: number }[]
}
