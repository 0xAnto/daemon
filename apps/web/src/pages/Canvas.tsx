import { useState, useEffect, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { api } from '@/lib/api'
import { useUIState } from '@/lib/use-ui-state'
import { DynamicRenderer } from '@/components/registry/DynamicRenderer'
import {
  fitnessSchema,
  learningSchema,
  remindersSchema,
  habitsSchema,
} from '@/components/registry/defaultSchemas'
import {
  calendarSchema as calendarAppSchema,
  financeSchema,
} from '@/components/apps/schemas'
import type { SkillInfo, WorkoutRecord } from '@/types'
import type { UISchema } from '@/components/registry/DynamicRenderer'

// Notes schema with composer
const notesSchema: UISchema = {
  version: '1.0',
  mode: 'notes',
  persistent_chat: true,
  layout: {
    type: 'stack',
    children: [
      {
        type: 'row',
        children: [
          {
            id: 'total_notes',
            component: 'metric_card',
            props: {
              title: 'Total Notes',
              icon: 'bar-chart',
              format: 'number',
              value: 0,
            },
          },
          {
            id: 'this_week',
            component: 'metric_card',
            props: {
              title: 'This Week',
              icon: 'calendar',
              format: 'number',
              value: 0,
            },
          },
        ],
      },
      {
        id: 'composer',
        component: 'note_composer',
        props: {},
      },
      {
        id: 'note_list',
        component: 'note_list',
        props: {
          title: 'All Notes',
          notes: [],
          show_search: true,
        },
      },
    ],
  },
}

const schemaMap: Record<string, UISchema> = {
  fitness: fitnessSchema,
  learning: learningSchema,
  reminders: remindersSchema,
  notes: notesSchema,
  habits: habitsSchema,
  calendar: calendarAppSchema,
  finance: financeSchema,
}

export default function Canvas() {
  const { skillId } = useParams<{ skillId: string }>()
  const navigate = useNavigate()
  const [skill, setSkill] = useState<SkillInfo | null>(null)
  const [skillData, setSkillData] = useState<Record<string, unknown>>({})

  // Fetch skill info
  useEffect(() => {
    if (!skillId) return
    api.getSkills().then((skills) => {
      setSkill(skills.find((s) => s.id === skillId) ?? null)
    }).catch(() => {})
  }, [skillId])

  // Fitness data
  useEffect(() => {
    if (skillId !== 'fitness') return

    Promise.all([api.getWorkouts(), api.getWorkoutStats()]).then(
      ([workouts, stats]) => {
        const now = new Date()
        const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)

        const weekWorkouts = workouts.filter(
          (w: WorkoutRecord) => new Date(w.createdAt || '') >= weekAgo
        )

        const totalDistance = workouts.reduce(
          (sum: number, w: WorkoutRecord) => sum + Number(w.data?.distance_km ?? 0),
          0
        )
        const totalDuration = workouts.reduce(
          (sum: number, w: WorkoutRecord) => sum + Number(w.data?.duration_min ?? 0),
          0
        )

        setSkillData({
          workouts_week: { value: weekWorkouts.length },
          total_distance: { value: Math.round(totalDistance * 10) / 10 },
          total_duration: { value: Math.round(totalDuration) },
          streak: { value: stats.weeklyCount ?? 0 },
          progress: {
            data: workouts.slice(-10).map((w: WorkoutRecord) => ({
              date: w.data?.date ?? w.createdAt,
              duration_minutes: w.data?.duration_min ?? 0,
            })),
          },
          recent_workouts: {
            workouts: workouts.slice(-5).reverse().map((w: WorkoutRecord) => ({
              type: w.data?.type ?? 'workout',
              duration_min: w.data?.duration_min ?? 0,
              distance_km: w.data?.distance_km,
              date: w.data?.date ?? w.createdAt,
            })),
          },
        })
      }
    ).catch(() => {})
  }, [skillId])

  // Learning data
  useEffect(() => {
    if (skillId !== 'learning') return

    Promise.all([api.getPracticeSessions(), api.getPracticeStats()]).then(
      ([sessions, stats]) => {
        const typedStats = stats as { totalSessions?: number; totalMinutes?: number; sessionsThisWeek?: number }

        setSkillData({
          sessions_week: { value: typedStats.sessionsThisWeek ?? 0 },
          total_sessions: { value: typedStats.totalSessions ?? 0 },
          total_hours: { value: Math.round((typedStats.totalMinutes ?? 0) / 60 * 10) / 10 },
          practice_trend: {
            data: sessions.slice(-10).map((s: Record<string, unknown>) => {
              const data = s.data as Record<string, unknown> | undefined
              return {
                date: data?.date ?? s.createdAt,
                duration_minutes: data?.duration_min ?? 0,
              }
            }),
          },
          recent_practice: {
            items: sessions.slice(-8).reverse().map((s: Record<string, unknown>) => {
              const data = s.data as Record<string, unknown> | undefined
              return {
                id: s.id,
                text: `${data?.subject ?? 'Practice'} — ${data?.duration_min ?? 0}min${data?.topic ? ` (${data.topic})` : ''}`,
                timestamp: s.createdAt as string,
                icon: 'book-open',
              }
            }),
          },
        })
      }
    ).catch(() => {})
  }, [skillId])

  // Reminders data
  useEffect(() => {
    if (skillId !== 'reminders') return

    api.getReminders().then((reminders) => {
      const now = new Date()
      const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)

      const pending = reminders.filter((r) => r.status === 'pending')
      const overdue = pending.filter((r) => new Date(r.dueAt) < now)
      const completedWeek = reminders.filter(
        (r) => r.status === 'completed' && new Date(r.createdAt) >= weekAgo
      )

      setSkillData({
        pending_count: { value: pending.length },
        overdue_count: { value: overdue.length },
        completed_week: { value: completedWeek.length },
        upcoming_reminders: {
          events: pending
            .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime())
            .slice(0, 10)
            .map((r) => ({
              id: r.id,
              title: r.title,
              date: r.dueAt,
              time: new Date(r.dueAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              type: 'reminder',
              relative_time: formatRelativeTime(new Date(r.dueAt)),
            })),
        },
        pending_checklist: {
          items: pending.slice(0, 10).map((r) => ({
            id: r.id,
            label: r.title,
            checked: false,
          })),
        },
      })
    }).catch(() => {})
  }, [skillId])

  // Calendar data (from reminders)
  useEffect(() => {
    if (skillId !== 'calendar') return

    api.getReminders().then((reminders) => {
      const now = new Date()
      const today = now.toISOString().slice(0, 10)
      const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
      const weekEnd = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000)

      const pending = reminders.filter((r) => r.status === 'pending')
      const todayEvents = pending.filter((r) => r.dueAt.slice(0, 10) === today)
      const tomorrowAndLater = pending
        .filter((r) => r.dueAt.slice(0, 10) >= tomorrow)
        .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime())

      // Build week view from reminders
      const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
      const startOfWeek = new Date(now)
      startOfWeek.setDate(now.getDate() - now.getDay()) // Sunday
      const weekDays = Array.from({ length: 7 }, (_, i) => {
        const d = new Date(startOfWeek)
        d.setDate(startOfWeek.getDate() + i)
        const dateStr = d.toISOString().slice(0, 10)
        const dayReminders = pending.filter((r) => r.dueAt.slice(0, 10) === dateStr)
        return {
          date: dateStr,
          day_name: dayNames[d.getDay()],
          is_today: dateStr === today,
          events: dayReminders.map((r) => ({
            title: r.title,
            time: new Date(r.dueAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            type: 'reminder',
          })),
        }
      })

      setSkillData({
        events_today: { value: todayEvents.length },
        events_week: { value: pending.filter((r) => new Date(r.dueAt) <= weekEnd).length },
        free_hours: { value: Math.max(0, 16 - todayEvents.length * 0.5) },
        today: {
          date: today,
          events: todayEvents.map((r) => {
            const due = new Date(r.dueAt)
            const startTime = `${String(due.getHours()).padStart(2, '0')}:${String(due.getMinutes()).padStart(2, '0')}`
            const endHour = due.getHours() + 1
            const endTime = `${String(endHour).padStart(2, '0')}:${String(due.getMinutes()).padStart(2, '0')}`
            return {
              id: r.id,
              title: r.title,
              start_time: startTime,
              end_time: endTime,
              type: 'reminder',
            }
          }),
        },
        upcoming: {
          events: tomorrowAndLater
            .slice(0, 8)
            .map((r) => ({
              id: r.id,
              title: r.title,
              date: r.dueAt,
              time: new Date(r.dueAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              type: 'reminder',
              relative_time: formatRelativeTime(new Date(r.dueAt)),
            })),
        },
        week: {
          days: weekDays,
        },
      })
    }).catch(() => {})
  }, [skillId])

  // Notes data
  const fetchNotes = useCallback(() => {
    if (skillId !== 'notes') return

    api.getNotes().then((notes) => {
      const now = new Date()
      const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
      const thisWeek = notes.filter((n: Record<string, unknown>) => new Date(n.createdAt as string) >= weekAgo)

      setSkillData({
        total_notes: { value: notes.length },
        this_week: { value: thisWeek.length },
        note_list: {
          notes: notes.map((n: Record<string, unknown>) => {
            const data = n.data as Record<string, unknown> | undefined
            return {
              id: n.id,
              title: data?.title ?? 'Untitled',
              content: data?.content ?? '',
              tags: data?.tags ?? [],
              created_at: n.createdAt,
              pinned: data?.pinned ?? false,
            }
          }),
        },
      })
    }).catch(() => {})
  }, [skillId])

  useEffect(() => {
    fetchNotes()

    // Listen for notes-updated custom event
    const handler = () => fetchNotes()
    window.addEventListener('notes-updated', handler)
    return () => window.removeEventListener('notes-updated', handler)
  }, [fetchNotes])

  // Habits data
  useEffect(() => {
    if (skillId !== 'habits') return

    api.getHabits().then((habitsData) => {
      const typedData = habitsData as { habits: { id: string; name: string; icon?: string; data: { date: string; completed: boolean }[] }[]; todayCount: number; bestStreak: number }

      setSkillData({
        active_habits: { value: typedData.habits?.length ?? 0 },
        best_streak: { value: typedData.bestStreak ?? 0 },
        done_today: { value: typedData.todayCount ?? 0 },
        habit_tracker: {
          habits: typedData.habits ?? [],
        },
      })
    }).catch(() => {})
  }, [skillId])

  const staticSchema = skillId ? schemaMap[skillId] : undefined
  const { schema: dynamicSchema } = useUIState(staticSchema ?? null)
  const schema = dynamicSchema ?? staticSchema

  return (
    <div className="flex h-full flex-col bg-zinc-950">
      {/* Top bar */}
      <header className="flex items-center gap-3 border-b border-zinc-800/60 bg-zinc-950/80 backdrop-blur-sm px-5 py-3 shrink-0">
        <button
          onClick={() => navigate('/')}
          className="flex items-center gap-1.5 text-sm text-zinc-400 hover:text-zinc-200 transition-colors rounded-lg px-2 py-1.5 hover:bg-zinc-800/60"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>
        <div className="h-4 w-px bg-zinc-800" />
        <span className="text-sm font-medium text-zinc-200">{skill?.name ?? skillId}</span>
        {skill && (
          <span
            className="text-[10px] font-medium px-1.5 py-0.5 rounded-full border"
            style={{
              color: skill.color,
              borderColor: `${skill.color}30`,
              backgroundColor: `${skill.color}10`,
            }}
          >
            {skill.status === 'active' ? 'Active' : 'Preview'}
          </span>
        )}
      </header>

      {/* Schema content */}
      <div className="flex-1 overflow-y-auto p-6">
        {schema ? (
          <DynamicRenderer
            schema={schema}
            data={skillData}
          />
        ) : null}

        {/* Welcome state when no data populated yet */}
        {(!schema || Object.keys(skillData).length === 0) && (
          <div className="flex items-center justify-center h-full">
            <p className="text-sm text-zinc-600">
              Start chatting with Daemon to build your dashboard.
            </p>
          </div>
        )}
      </div>
    </div>
  )
}

function formatRelativeTime(date: Date): string {
  const now = new Date()
  const diff = date.getTime() - now.getTime()
  const absDiff = Math.abs(diff)
  const isPast = diff < 0

  if (absDiff < 60 * 1000) return 'just now'
  if (absDiff < 60 * 60 * 1000) {
    const mins = Math.round(absDiff / (60 * 1000))
    return isPast ? `${mins}m ago` : `in ${mins}m`
  }
  if (absDiff < 24 * 60 * 60 * 1000) {
    const hours = Math.round(absDiff / (60 * 60 * 1000))
    return isPast ? `${hours}h ago` : `in ${hours}h`
  }
  const days = Math.round(absDiff / (24 * 60 * 60 * 1000))
  return isPast ? `${days}d ago` : `in ${days}d`
}
