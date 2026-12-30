import type {
  AgentRun,
  Approval,
  ApprovalPlan,
  Day,
  Episode,
  Feel,
  ImportAction,
  ImportActivity,
  ImportPreview,
  ImportResult,
  LiftHistory,
  MessageMetadata,
  PlanView,
  ProfileFact,
  Session,
  StreamChunk,
  WeekReview,
  WorkoutRecord,
} from '@/types'

const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}

async function send(path: string, init?: RequestInit & { json?: unknown }): Promise<Response> {
  const { json, ...rest } = init ?? {}
  const res = await fetch(path, {
    ...rest,
    ...(json === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(json) }),
  }).catch((err) => {
    if (rest.signal?.aborted) throw err
    throw new ApiError('The server does not answer. Check that the backend runs.', 0)
  })
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    throw new ApiError(body?.error ?? `The server returned an error (${res.status}).`, res.status)
  }
  return res
}

async function request<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  return (await send(path, init)).json()
}

/** Reads `data:` lines from the SSE body. */
async function* readChunks(body: ReadableStream<Uint8Array>): AsyncGenerator<StreamChunk> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) return
      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split(/\r?\n/)
      buffer = lines.pop() ?? ''
      for (const line of lines) {
        if (line.startsWith('data:')) yield JSON.parse(line.slice(5))
      }
    }
  } finally {
    reader.cancel().catch(() => {})
  }
}

export const api = {
  /** Resolves when the server accepts the message. */
  async chat(message: string, sessionId: string, signal: AbortSignal): Promise<AsyncGenerator<StreamChunk>> {
    const res = await send('/v1/chat', { method: 'POST', json: { message, sessionId, timezone }, signal })
    return readChunks(res.body!)
  },

  getSessions: async () => (await request<{ sessions: Session[] }>('/v1/sessions')).sessions,
  getMessages: async (sessionId: string) =>
    (
      await request<{
        messages: { id: string; role: 'user' | 'assistant'; content: string; metadata?: MessageMetadata; createdAt: string }[]
      }>(`/v1/sessions/${sessionId}/messages`)
    ).messages,
  renameSession: (id: string, title: string) => request(`/v1/sessions/${id}`, { method: 'PATCH', json: { title } }),
  deleteSession: (id: string) => request(`/v1/sessions/${id}`, { method: 'DELETE' }),

  getApprovals: async (sessionId: string) =>
    (await request<{ approvals: Approval[] }>(`/v1/approvals?sessionId=${sessionId}`)).approvals,
  decide: (id: string, decision: 'approve' | 'reject') =>
    request<{ approval: Approval; message: string }>(`/v1/approvals/${id}`, { method: 'POST', json: { decision } }),
  getApprovalPlan: (id: string) =>
    request<ApprovalPlan>(`/v1/approvals/${id}/plan?timezone=${encodeURIComponent(timezone)}`),

  getRuns: async () => (await request<{ runs: AgentRun[] }>('/v1/runs?limit=50')).runs,
  getRun: async (id: string) => (await request<{ run: AgentRun }>(`/v1/runs/${id}`)).run,

  getPlan: async () =>
    (await request<{ plan: PlanView | null }>(`/v1/fitness/plan?timezone=${encodeURIComponent(timezone)}`)).plan,
  moveSession: async (body: { planId: string; sessionId: string; fromDay: Day; toDay: Day }) =>
    (await request<{ plan: PlanView }>('/v1/fitness/plan/move', { method: 'POST', json: { ...body, timezone } })).plan,
  completeSession: (body: { planId: string; sessionId: string; durationMin?: number; distanceKm?: number; notes?: string }) =>
    request<{ plan: PlanView; workoutId: string }>('/v1/fitness/plan/complete', { method: 'POST', json: { ...body, timezone } }),
  deleteWorkout: (id: string) => request(`/v1/fitness/workouts/${id}`, { method: 'DELETE' }),

  previewImport: (files: File[], signal: AbortSignal) => {
    const body = new FormData()
    body.set('timezone', timezone)
    for (const file of files) body.append('files', file)
    return request<ImportPreview>('/v1/fitness/import/preview', { method: 'POST', body, signal })
  },
  importActivities: (activities: (ImportActivity & { action: ImportAction })[]) =>
    request<ImportResult>('/v1/fitness/import', { method: 'POST', json: { timezone, activities } }),
  undoImport: (importId: string) => request<{ deleted: number }>(`/v1/fitness/import/${importId}`, { method: 'DELETE' }),

  /** Without a week, the newest review. With `feel`, the review for that answer. */
  getReview: async (options: { week?: number; feel?: Feel } = {}) => {
    const query = new URLSearchParams({ timezone })
    if (options.week) query.set('week', String(options.week))
    if (options.feel) query.set('feel', options.feel)
    return (await request<{ review: WeekReview | null }>(`/v1/fitness/review?${query}`)).review
  },
  decideReview: (body: {
    planId: string
    week: number
    version: string
    feel?: Feel
    decision: 'apply' | 'keep'
    sessionIds?: string[]
  }) => request<{ review: WeekReview; plan: PlanView }>('/v1/fitness/review', { method: 'POST', json: { ...body, timezone } }),
  undoReview: (body: { planId: string; week: number }) =>
    request<{ review: WeekReview; plan: PlanView }>('/v1/fitness/review/undo', { method: 'POST', json: { ...body, timezone } }),

  getStrength: async () => (await request<{ lifts: LiftHistory[] }>('/v1/fitness/strength')).lifts,
  getWorkouts: async () => (await request<{ workouts: WorkoutRecord[] }>('/v1/memory/workouts')).workouts,

  getProfile: async () => (await request<{ facts: ProfileFact[] }>('/v1/memory/profile')).facts,
  updateProfileFact: (id: string, value: string) =>
    request(`/v1/memory/profile/${id}`, { method: 'PATCH', json: { value } }),
  deleteProfileFact: (id: string) => request(`/v1/memory/profile/${id}`, { method: 'DELETE' }),
  getEpisodes: async () => (await request<{ episodes: Episode[] }>('/v1/memory/episodes')).episodes,
}
