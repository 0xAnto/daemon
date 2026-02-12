// UI Mutation types
export type UIMutation =
  | { action: 'set_schema'; schema: Record<string, unknown> }
  | { action: 'update_component'; componentId: string; props: Record<string, unknown> }
  | { action: 'remove_component'; componentId: string }
  | { action: 'set_mode'; mode: string }

// Stream chunk types from the backend SSE
export type StreamChunk =
  | { type: 'text_delta'; text: string }
  | { type: 'tool_call_start'; toolName: string; toolCallId: string }
  | { type: 'tool_call_delta'; toolCallId: string; partialArgs: string }
  | { type: 'tool_call_end'; toolCallId: string }
  | { type: 'tool_result'; toolCallId: string; result: unknown }
  | { type: 'ui_mutation'; mutation: UIMutation }
  | { type: 'done'; usage: { inputTokens: number; outputTokens: number } }
  | { type: 'error'; error: string }

// UI Schema Protocol (from daemon.txt section 5)
export interface UISchema {
  version: '1.0'
  mode: string
  layout: LayoutNode
  modals?: ModalNode[]
  persistent_chat: boolean
  theme_hints?: {
    accent_color?: string
    density?: 'compact' | 'normal' | 'spacious'
  }
}

export interface LayoutNode {
  type: 'stack' | 'row' | 'tabs' | 'grid' | 'split'
  children: (ComponentNode | LayoutNode)[]
  props?: Record<string, unknown>
}

export interface ComponentNode {
  id: string
  component: string
  props: Record<string, unknown>
  data_source?: {
    skill_id: string
    entity_type: string
    query: Record<string, unknown>
  }
  actions?: ActionBinding[]
}

export interface ActionBinding {
  trigger: 'click' | 'submit' | 'change'
  target_element?: string
  tool: string
  params_template: Record<string, string>
}

export interface ModalNode {
  id: string
  title: string
  content: ComponentNode | LayoutNode
}

// Chat message model
export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  toolCalls?: ToolCallInfo[]
  timestamp: Date
  isStreaming?: boolean
  usage?: { inputTokens: number; outputTokens: number }
}

export interface ToolCallInfo {
  id: string
  name: string
  args: unknown
  result?: unknown
  status: 'calling' | 'done'
}

// Memory types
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
  importance: number
  createdAt: string
  metadata: Record<string, unknown>
}

// Session types
export interface Session {
  session_id: string
  title: string | null
  last_message_at: string
  created_at: string
  message_count: number
  first_message: string | null
}

// Auth types
export interface AuthUser {
  id: string
  email: string
  name: string
  avatarUrl?: string | null
}

export interface SkillInfo {
  id: string
  name: string
  description: string
  icon: string
  color: string
  status: 'active' | 'preview'
}

// Skill data
export interface WorkoutRecord {
  id: string
  data: {
    type: string
    duration_min: number
    distance_km?: number
    exercises?: string[]
    notes?: string
    date?: string
    pace_per_km?: string
    [key: string]: unknown
  }
  createdAt: string
}

export interface TrainingPlan {
  id: string
  data: {
    name: string
    goal: string
    weeks: number
    sessions_per_week: number
    schedule: TrainingWeek[]
    notes?: string
    created_by_ai: boolean
    [key: string]: unknown
  }
  createdAt: string
}

export interface TrainingWeek {
  week: number
  focus: string
  sessions: TrainingSession[]
}

export interface TrainingSession {
  day: string
  type: string
  description: string
  duration_min?: number
  distance_km?: number
  intensity?: string
}
