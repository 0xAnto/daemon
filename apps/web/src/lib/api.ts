import type { StreamChunk, ProfileFact, Episode, WorkoutRecord, TrainingPlan, AuthUser, SkillInfo, ChatMessage, Session } from '@/types'

const API_BASE = '' // Vite proxy handles /v1 -> localhost:3000

function getHeaders(): HeadersInit {
  const headers: HeadersInit = { 'Content-Type': 'application/json' }
  const token = localStorage.getItem('daemon_token')
  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }
  return headers
}

async function authFetch(url: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(url, {
    ...init,
    headers: { ...getHeaders(), ...init?.headers },
  })

  // Auto-clear token on 401
  if (res.status === 401) {
    const token = localStorage.getItem('daemon_token')
    if (token) {
      localStorage.removeItem('daemon_token')
      window.location.reload()
    }
  }

  return res
}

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

        // Process complete SSE messages (separated by double newline)
        const messages = buffer.split('\n\n')
        // Keep the last incomplete chunk in the buffer
        buffer = messages.pop() ?? ''

        for (const message of messages) {
          if (!message.trim()) continue

          // Extract the data line from SSE format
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

              // Close stream when we receive the done event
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

export const api = {
  // --- Auth ---

  async login(email: string, password: string): Promise<{ token: string; user: AuthUser }> {
    const res = await fetch(`${API_BASE}/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })
    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      throw new Error(data.error || `Login failed: ${res.status}`)
    }
    return res.json()
  },

  async register(email: string, password: string, name: string): Promise<{ token: string; user: AuthUser }> {
    const res = await fetch(`${API_BASE}/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, name }),
    })
    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      throw new Error(data.error || `Registration failed: ${res.status}`)
    }
    return res.json()
  },

  async loginWithGoogle(credential: string): Promise<{ token: string; user: AuthUser }> {
    const res = await fetch(`${API_BASE}/v1/auth/google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ credential }),
    })
    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      throw new Error(data.error || `Google login failed: ${res.status}`)
    }
    return res.json()
  },

  async me(): Promise<AuthUser> {
    const res = await authFetch(`${API_BASE}/v1/auth/me`)
    if (!res.ok) throw new Error(`Auth check failed: ${res.status}`)
    const data = await res.json()
    return data.user
  },

  async logout(): Promise<void> {
    await authFetch(`${API_BASE}/v1/auth/logout`, { method: 'POST' })
  },

  async updateMe(name: string): Promise<AuthUser> {
    const res = await authFetch(`${API_BASE}/v1/auth/me`, {
      method: 'PATCH',
      body: JSON.stringify({ name }),
    })
    if (!res.ok) throw new Error(`Failed to update user: ${res.status}`)
    const data = await res.json()
    return data.user
  },

  // --- Skills ---

  async getSkills(): Promise<SkillInfo[]> {
    const res = await authFetch(`${API_BASE}/v1/skills`)
    if (!res.ok) throw new Error(`Failed to fetch skills: ${res.status}`)
    const data = await res.json()
    return data.skills ?? []
  },

  async getSkillSummary(skillId: string): Promise<string> {
    const res = await authFetch(`${API_BASE}/v1/skills/${skillId}/summary`)
    if (!res.ok) return ''
    const data = await res.json()
    return data.summary ?? ''
  },

  // --- Chat ---

  async createSession(id: string): Promise<{ sessionId: string }> {
    const res = await authFetch(`${API_BASE}/v1/sessions`, {
      method: 'POST',
      body: JSON.stringify({ id }),
    })
    if (!res.ok) throw new Error(`Failed to create session: ${res.status}`)
    return res.json()
  },

  async chat(message: string, sessionId: string): Promise<ReadableStream<StreamChunk>> {
    const res = await authFetch(`${API_BASE}/v1/chat`, {
      method: 'POST',
      body: JSON.stringify({ message, sessionId }),
    })

    if (!res.ok) {
      throw new Error(`Chat request failed: ${res.status} ${res.statusText}`)
    }

    if (!res.body) {
      throw new Error('Response body is null — streaming not supported')
    }

    return parseSSEStream(res)
  },

  // --- Memory ---

  async getProfile(): Promise<ProfileFact[]> {
    const res = await authFetch(`${API_BASE}/v1/memory/profile`)
    if (!res.ok) throw new Error(`Failed to fetch profile: ${res.status}`)
    const data = await res.json()
    return data.facts ?? []
  },

  async getEpisodes(): Promise<Episode[]> {
    const res = await authFetch(`${API_BASE}/v1/memory/episodes`)
    if (!res.ok) throw new Error(`Failed to fetch episodes: ${res.status}`)
    const data = await res.json()
    return data.episodes ?? []
  },

  async updateProfileFact(id: string, value: string): Promise<ProfileFact> {
    const res = await authFetch(`${API_BASE}/v1/memory/profile/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ value }),
    })
    if (!res.ok) throw new Error(`Failed to update profile fact: ${res.status}`)
    const data = await res.json()
    return data.fact
  },

  async deleteProfileFact(id: string): Promise<void> {
    await authFetch(`${API_BASE}/v1/memory/profile/${id}`, { method: 'DELETE' })
  },

  async getWorkouts(): Promise<WorkoutRecord[]> {
    const res = await authFetch(`${API_BASE}/v1/memory/workouts`)
    if (!res.ok) throw new Error(`Failed to fetch workouts: ${res.status}`)
    const data = await res.json()
    return data.workouts ?? []
  },

  async getWorkoutStats(): Promise<Record<string, unknown>> {
    const res = await authFetch(`${API_BASE}/v1/memory/workouts/stats`)
    if (!res.ok) throw new Error(`Failed to fetch workout stats: ${res.status}`)
    const data = await res.json()
    return data.stats ?? {}
  },

  async getPracticeSessions(): Promise<Record<string, unknown>[]> {
    const res = await authFetch(`${API_BASE}/v1/memory/practice-sessions`)
    if (!res.ok) return []
    const data = await res.json()
    return data.sessions ?? []
  },

  async getPracticeStats(): Promise<Record<string, unknown>> {
    const res = await authFetch(`${API_BASE}/v1/memory/practice-sessions/stats`)
    if (!res.ok) return {}
    const data = await res.json()
    return data.stats ?? {}
  },

  async getTrainingPlans(): Promise<TrainingPlan[]> {
    const res = await authFetch(`${API_BASE}/v1/memory/training-plans`)
    if (!res.ok) return []
    const data = await res.json()
    return data.plans ?? []
  },

  // --- Sessions ---

  async getSessions(): Promise<Session[]> {
    const res = await authFetch(`${API_BASE}/v1/sessions`)
    if (!res.ok) return []
    const data = await res.json()
    return data.sessions ?? []
  },

  async deleteSession(id: string): Promise<void> {
    await authFetch(`${API_BASE}/v1/sessions/${id}`, { method: 'DELETE' })
  },

  async getSessionMessages(sessionId: string): Promise<{ role: string; content: string; createdAt: string }[]> {
    const res = await authFetch(`${API_BASE}/v1/sessions/${sessionId}/messages`)
    if (!res.ok) return []
    const data = await res.json()
    return data.messages ?? []
  },

  // --- Reminders ---

  async getReminders(status?: string): Promise<{ id: string; title: string; message: string | null; dueAt: string; recurrence: unknown; status: string; source: string; createdAt: string }[]> {
    const params = status ? `?status=${status}` : ''
    const res = await authFetch(`${API_BASE}/v1/reminders${params}`)
    if (!res.ok) return []
    const data = await res.json()
    return data.reminders ?? []
  },

  async createReminder(reminder: { title: string; message?: string; dueAt: string; recurrence?: Record<string, unknown> }): Promise<unknown> {
    const res = await authFetch(`${API_BASE}/v1/reminders`, {
      method: 'POST',
      body: JSON.stringify(reminder),
    })
    if (!res.ok) throw new Error(`Failed to create reminder: ${res.status}`)
    return res.json()
  },

  async updateReminderStatus(id: string, status: string): Promise<void> {
    await authFetch(`${API_BASE}/v1/reminders/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    })
  },

  async deleteReminder(id: string): Promise<void> {
    await authFetch(`${API_BASE}/v1/reminders/${id}`, { method: 'DELETE' })
  },

  // --- Notifications ---

  async getNotifications(): Promise<{ id: string; reminderId: string | null; title: string; body: string | null; read: boolean; createdAt: string }[]> {
    const res = await authFetch(`${API_BASE}/v1/notifications`)
    if (!res.ok) return []
    const data = await res.json()
    return data.notifications ?? []
  },

  async getUnreadNotificationCount(): Promise<number> {
    const res = await authFetch(`${API_BASE}/v1/notifications/unread-count`)
    if (!res.ok) return 0
    const data = await res.json()
    return data.count ?? 0
  },

  async markNotificationRead(id: string): Promise<void> {
    await authFetch(`${API_BASE}/v1/notifications/${id}/read`, { method: 'PATCH' })
  },

  // --- Notes ---

  async getNotes(): Promise<Record<string, unknown>[]> {
    const res = await authFetch(`${API_BASE}/v1/notes`)
    if (!res.ok) return []
    const data = await res.json()
    return data.notes ?? []
  },

  async createNote(note: { title: string; content: string; tags?: string[] }): Promise<unknown> {
    const res = await authFetch(`${API_BASE}/v1/notes`, {
      method: 'POST',
      body: JSON.stringify(note),
    })
    if (!res.ok) throw new Error(`Failed to create note: ${res.status}`)
    return res.json()
  },

  async updateNote(id: string, updates: { title?: string; content?: string; tags?: string[]; pinned?: boolean }): Promise<unknown> {
    const res = await authFetch(`${API_BASE}/v1/notes/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    })
    if (!res.ok) throw new Error(`Failed to update note: ${res.status}`)
    return res.json()
  },

  async deleteNote(id: string): Promise<void> {
    await authFetch(`${API_BASE}/v1/notes/${id}`, { method: 'DELETE' })
  },

  // --- Habits ---

  async getHabits(): Promise<Record<string, unknown>> {
    const res = await authFetch(`${API_BASE}/v1/habits`)
    if (!res.ok) return { habits: [], todayCount: 0, bestStreak: 0 }
    return res.json()
  },

  async createHabit(habit: { name: string; icon?: string }): Promise<unknown> {
    const res = await authFetch(`${API_BASE}/v1/habits`, {
      method: 'POST',
      body: JSON.stringify(habit),
    })
    if (!res.ok) throw new Error(`Failed to create habit: ${res.status}`)
    return res.json()
  },

  async completeHabit(id: string): Promise<void> {
    await authFetch(`${API_BASE}/v1/habits/${id}/complete`, { method: 'POST' })
  },

  async uncompleteHabit(id: string): Promise<void> {
    await authFetch(`${API_BASE}/v1/habits/${id}/complete`, { method: 'DELETE' })
  },

  // --- Billing ---

  async getPlans(): Promise<{ id: string; name: string; priceCents: number; dailyMessageLimit: number | null; monthlyTokenLimit: number | null; modelTier: string; features: Record<string, unknown> }[]> {
    const res = await authFetch(`${API_BASE}/v1/billing/plans`)
    if (!res.ok) return []
    const data = await res.json()
    return data.plans ?? []
  },

  async getSubscription(): Promise<{ subscription: { id: string; planId: string; creditBalance: number; status: string; startedAt: string; expiresAt: string | null } | null; plan: { id: string; name: string; priceCents: number; dailyMessageLimit: number | null; modelTier: string; features: Record<string, unknown> } | null }> {
    const res = await authFetch(`${API_BASE}/v1/billing/subscription`)
    if (!res.ok) return { subscription: null, plan: null }
    return res.json()
  },

  async getUsage(): Promise<{ today: { messages: number; inputTokens: number; outputTokens: number }; month: { messages: number; inputTokens: number; outputTokens: number }; daily: { date: string; messages: number; tokens: number }[] }> {
    const res = await authFetch(`${API_BASE}/v1/billing/usage`)
    if (!res.ok) return { today: { messages: 0, inputTokens: 0, outputTokens: 0 }, month: { messages: 0, inputTokens: 0, outputTokens: 0 }, daily: [] }
    return res.json()
  },

  async getCredits(): Promise<{ balance: number; ledger: { id: string; amount: number; type: string; description: string; createdAt: string }[] }> {
    const res = await authFetch(`${API_BASE}/v1/billing/credits`)
    if (!res.ok) return { balance: 0, ledger: [] }
    return res.json()
  },

  async purchaseCredits(amount: number): Promise<{ balance: number; purchased: number }> {
    const res = await authFetch(`${API_BASE}/v1/billing/credits/purchase`, {
      method: 'POST',
      body: JSON.stringify({ amount }),
    })
    if (!res.ok) throw new Error('Purchase failed')
    return res.json()
  },

  async upgradePlan(planId: string): Promise<void> {
    const res = await authFetch(`${API_BASE}/v1/billing/subscription/upgrade`, {
      method: 'POST',
      body: JSON.stringify({ planId }),
    })
    if (!res.ok) throw new Error('Upgrade failed')
  },

  // --- Consolidated initial load ---

  async getInitialData(): Promise<{
    profile: ProfileFact[]
    skills: (SkillInfo & { summary: string })[]
    workoutStats: Record<string, unknown>
    recentWorkouts: WorkoutRecord[]
    trainingPlans: TrainingPlan[]
    unreadNotifications: number
  }> {
    const res = await authFetch(`${API_BASE}/v1/ui/initial-data`)
    if (!res.ok) throw new Error(`Failed to fetch initial data: ${res.status}`)
    return res.json()
  },

  async health(): Promise<{ status: string }> {
    const res = await fetch(`${API_BASE}/health`)
    if (!res.ok) throw new Error(`Health check failed: ${res.status}`)
    return res.json()
  },
}
