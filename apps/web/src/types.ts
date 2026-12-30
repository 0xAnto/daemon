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

/** One kilometer of a workout. The last one can be shorter. */
export interface Split {
  km: number
  sec: number
  hr?: number
}

export interface WorkoutRecord {
  id: string
  data: {
    type: string
    title?: string
    started_at?: string
    avg_hr?: number
    max_hr?: number
    elevation_m?: number
    splits?: Split[]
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
  workout?: {
    id: string
    durationMin?: number
    distanceKm?: number
    pacePerKm?: string
    exercises: string[]
    avgHr?: number
    maxHr?: number
    elevationM?: number
    splits?: Split[]
  }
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
  source?: SourceRef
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

export interface ImportActivity {
  key: string
  fileName: string
  type: string
  title?: string
  startedAt: string
  /** The local day. */
  date: string
  durationMin: number
  distanceKm?: number
  pacePerKm?: string
  avgHr?: number
  maxHr?: number
  elevationM?: number
  splits?: Split[]
  match: { status: 'new' | 'imported' | 'similar'; workoutId?: string; label?: string }
  /** The session that this activity completes. */
  planSession?: { id: string; day: string; title: string }
}

export type ImportAction = 'add' | 'update'

export interface ImportPreview {
  activities: ImportActivity[]
  errors: { fileName: string; error: string }[]
}

export interface ImportResult {
  importId: string
  added: number
  updated: number
  skipped: number
  sessionsDone: number
}

export type Feel = 'easy' | 'right' | 'hard' | 'pain'

export interface SessionValues {
  type: string
  description: string
  distanceKm?: number
  durationMin?: number
  intensity?: string
}

export interface SessionChange {
  sessionId: string
  day: string
  date: string
  before: SessionValues
  after: SessionValues
  reason: string
  source?: SourceRef
}

export interface SourceRef {
  name: string
  url: string
}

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
  startDate: string
  status: 'open' | 'applied' | 'kept' | 'expired'
  feel?: Feel
  facts: WeekFacts
  previous?: WeekFacts
  sessions: {
    id: string
    day: string
    date: string
    status: SessionStatus
    planned: SessionValues
    actual?: { durationMin?: number; distanceKm?: number; pacePerKm?: string; avgHr?: number }
  }[]
  headline: string
  notes: { tone: PlanInsight['tone']; text: string; source?: SourceRef }[]
  nextWeek?: { week: number; startDate: string; focus: string; plannedKm: number; newKm: number }
  /** Empty if the plan stays as it is. */
  changes: SessionChange[]
  version: string
  canUndo: boolean
}

export type ApprovalPlan = { current: PlanView | null; proposed: PlanView } & (
  | { kind: 'replace' }
  | { kind: 'adjust'; week: number; reason: string; changes: SessionChange[] }
)
