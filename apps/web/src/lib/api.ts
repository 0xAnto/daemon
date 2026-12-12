import type { StreamChunk, ProfileFact, Episode, WorkoutRecord, TrainingPlan, SkillInfo, Session } from '@/types'

const API_BASE = '' // Vite proxy handles /v1 -> localhost:3000

/**
 * Parse an SSE stream from a fetch Response into StreamChunk objects.
 * The backend sends: event: <type>\ndata: <json>\n\n
 */
function parseSSEStream(response: Response): ReadableStream<StreamChunk> {
  const reader = response.body!.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  return new ReadableStream<StreamChunk>({
    async pull(controller) {
      while (true) {
        const { done, value } = await reader.read()

        if (done) {
          controller.close()
          return
        }

        buffer += decoder.decode(value, { stream: true })

        const messages = buffer.split('\n\n')
        buffer = messages.pop() ?? ''

        for (const message of messages) {
          if (!message.trim()) continue

          let data: string | null = null
          for (const line of message.split('\n')) {
            if (line.startsWith('data:')) {
              data = line.slice(5).trim()
            }
          }

          if (data) {
            try {
              const chunk = JSON.parse(data) as StreamChunk
              controller.enqueue(chunk)
              if (chunk.type === 'done' || chunk.type === 'error') {
                controller.close()
                reader.cancel()
                return
              }
            } catch {
              // Skip malformed JSON
            }
          }
        }
      }
    },
    cancel() {
      reader.cancel()
    },
  })
}

const JSON_HEADERS = { 'Content-Type': 'application/json' }

export const api = {
  // --- Skills ---

  async getSkills(): Promise<SkillInfo[]> {
    const res = await fetch(`${API_BASE}/v1/skills`)
    if (!res.ok) throw new Error(`Failed to fetch skills: ${res.status}`)
    const data = await res.json()
    return data.skills ?? []
  },

  // --- Chat ---

  async createSession(id: string): Promise<{ sessionId: string }> {
    const res = await fetch(`${API_BASE}/v1/sessions`, {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ id }),
    })
    if (!res.ok) throw new Error(`Failed to create session: ${res.status}`)
    return res.json()
  },

  async chat(message: string, sessionId: string, signal?: AbortSignal): Promise<ReadableStream<StreamChunk>> {
    const res = await fetch(`${API_BASE}/v1/chat`, {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ message, sessionId }),
      signal,
    })
    if (!res.ok) throw new Error(`Chat request failed: ${res.status} ${res.statusText}`)
    if (!res.body) throw new Error('Response body is null — streaming not supported')
    return parseSSEStream(res)
  },

  // --- Memory ---

  async getProfile(): Promise<ProfileFact[]> {
    const res = await fetch(`${API_BASE}/v1/memory/profile`)
    if (!res.ok) throw new Error(`Failed to fetch profile: ${res.status}`)
    const data = await res.json()
    return data.facts ?? []
  },

  async getEpisodes(): Promise<Episode[]> {
    const res = await fetch(`${API_BASE}/v1/memory/episodes`)
    if (!res.ok) throw new Error(`Failed to fetch episodes: ${res.status}`)
    const data = await res.json()
    return data.episodes ?? []
  },

  async updateProfileFact(id: string, value: string): Promise<ProfileFact> {
    const res = await fetch(`${API_BASE}/v1/memory/profile/${id}`, {
      method: 'PATCH',
      headers: JSON_HEADERS,
      body: JSON.stringify({ value }),
    })
    if (!res.ok) throw new Error(`Failed to update profile fact: ${res.status}`)
    const data = await res.json()
    return data.fact
  },

  async deleteProfileFact(id: string): Promise<void> {
    await fetch(`${API_BASE}/v1/memory/profile/${id}`, { method: 'DELETE' })
  },

  async getWorkouts(): Promise<WorkoutRecord[]> {
    const res = await fetch(`${API_BASE}/v1/memory/workouts`)
    if (!res.ok) throw new Error(`Failed to fetch workouts: ${res.status}`)
    const data = await res.json()
    return data.workouts ?? []
  },

  async getWorkoutStats(): Promise<Record<string, unknown>> {
    const res = await fetch(`${API_BASE}/v1/memory/workouts/stats`)
    if (!res.ok) throw new Error(`Failed to fetch workout stats: ${res.status}`)
    const data = await res.json()
    return data.stats ?? {}
  },

  async getTrainingPlans(): Promise<TrainingPlan[]> {
    const res = await fetch(`${API_BASE}/v1/memory/training-plans`)
    if (!res.ok) return []
    const data = await res.json()
    return data.plans ?? []
  },

  // --- Sessions ---

  async getSessions(): Promise<Session[]> {
    const res = await fetch(`${API_BASE}/v1/sessions`)
    if (!res.ok) return []
    const data = await res.json()
    return data.sessions ?? []
  },

  async deleteSession(id: string): Promise<void> {
    await fetch(`${API_BASE}/v1/sessions/${id}`, { method: 'DELETE' })
  },

  async getSessionMessages(sessionId: string): Promise<{ role: string; content: string; createdAt: string }[]> {
    const res = await fetch(`${API_BASE}/v1/sessions/${sessionId}/messages`)
    if (!res.ok) return []
    const data = await res.json()
    return data.messages ?? []
  },

  // --- Consolidated initial load ---

  async getInitialData(): Promise<{
    profile: ProfileFact[]
    skills: (SkillInfo & { summary: string })[]
    workoutStats: Record<string, unknown>
    recentWorkouts: WorkoutRecord[]
    trainingPlans: TrainingPlan[]
  }> {
    const res = await fetch(`${API_BASE}/v1/ui/initial-data`)
    if (!res.ok) throw new Error(`Failed to fetch initial data: ${res.status}`)
    return res.json()
  },

  async health(): Promise<{ status: string }> {
    const res = await fetch(`${API_BASE}/health`)
    if (!res.ok) throw new Error(`Health check failed: ${res.status}`)
    return res.json()
  },
}
