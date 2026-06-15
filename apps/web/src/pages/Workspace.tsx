import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUp, X, MessageSquare, Plus, Brain } from 'lucide-react'
import clsx from 'clsx'
import { api } from '@/lib/api'
import { useChat } from '@/lib/use-chat'
import { useUIState } from '@/lib/use-ui-state'
import { DynamicRenderer } from '@/components/registry/DynamicRenderer'
import { fitnessSchema } from '@/components/registry/defaultSchemas'
import { MessageBubble } from '@/components/chat/MessageBubble'
import type { UISchema } from '@/components/registry/DynamicRenderer'
import type { WorkoutRecord } from '@/types'

function greeting(): string {
  const h = new Date().getHours()
  if (h < 5) return 'Still up'
  if (h < 12) return 'Good morning'
  if (h < 17) return 'Good afternoon'
  return 'Good evening'
}

function shortDate(d: Date): string {
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

// Build the data map the DynamicRenderer merges onto each component (keyed by id)
function buildWorkspaceData(stats: Record<string, unknown>, workouts: WorkoutRecord[]) {
  const ordered = [...workouts].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  )
  return {
    workouts_week: { value: Number(stats.weeklyCount ?? 0) },
    total_distance: { value: Number(stats.totalDistance ?? 0) },
    total_duration: { value: Number(stats.totalMinutes ?? 0) },
    progress: {
      data: ordered.map((w) => ({
        date: shortDate(new Date(w.createdAt)),
        duration_minutes: Number(w.data?.duration_min ?? 0),
      })),
    },
    recent_workouts: {
      workouts: [...workouts]
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .map((w) => ({
          id: w.id,
          type: String(w.data?.type ?? 'workout'),
          duration_minutes: Number(w.data?.duration_min ?? 0),
          distance_km: w.data?.distance_km != null ? Number(w.data.distance_km) : undefined,
          logged_at: w.createdAt,
        })),
    },
  }
}

export default function Workspace() {
  const chat = useChat()
  const { schema } = useUIState(fitnessSchema as UISchema)
  const [data, setData] = useState<Record<string, unknown>>({})
  const [subtitle, setSubtitle] = useState<string>('')
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [input, setInput] = useState('')
  const taRef = useRef<HTMLTextAreaElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  const refresh = useCallback(async () => {
    try {
      const [initial, workouts] = await Promise.all([api.getInitialData(), api.getWorkouts()])
      setData(buildWorkspaceData(initial.workoutStats, workouts))
      const goal = initial.profile.find((f) => f.key === 'goal')?.value
      const week = Number(initial.workoutStats.weeklyCount ?? 0)
      setSubtitle(
        [week ? `${week} workout${week === 1 ? '' : 's'} this week` : 'No workouts yet this week', goal]
          .filter(Boolean)
          .join('  ·  '),
      )
    } catch {
      /* offline — workspace renders with static schema */
    }
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  // Re-pull workspace data whenever a turn finishes (the agent may have logged a workout)
  const wasStreaming = useRef(false)
  useEffect(() => {
    if (wasStreaming.current && !chat.isStreaming) refresh()
    wasStreaming.current = chat.isStreaming
  }, [chat.isStreaming, refresh])

  // Auto-scroll the drawer thread
  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [chat.messages])

  useEffect(() => {
    const ta = taRef.current
    if (!ta) return
    ta.style.height = 'auto'
    ta.style.height = `${Math.min(ta.scrollHeight, 140)}px`
  }, [input])

  const submit = useCallback(() => {
    const text = input.trim()
    if (!text || chat.isStreaming) return
    chat.sendMessage(text)
    setInput('')
    setDrawerOpen(true)
    if (taRef.current) taRef.current.style.height = 'auto'
  }, [input, chat])

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      submit()
    }
  }

  return (
    <div className="flex h-full flex-col">
      {/* ---- Menu bar ---- */}
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-white/[0.06] px-5">
        <div className="flex items-center gap-3">
          <span className="relative flex h-1.5 w-1.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400/60" />
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400/90" />
          </span>
          <span className="font-mono text-[13px] font-semibold uppercase tracking-[0.2em] text-zinc-100">
            daemon
          </span>
          <span className="text-white/15">/</span>
          <span className="font-mono text-[11px] uppercase tracking-widest text-zinc-500">fitness</span>
        </div>

        <nav className="flex items-center gap-1">
          <span className="rounded-md px-2.5 py-1 font-mono text-[11px] uppercase tracking-wider text-zinc-300">
            Workspace
          </span>
          <Link
            to="/memory"
            className="flex items-center gap-1.5 rounded-md px-2.5 py-1 font-mono text-[11px] uppercase tracking-wider text-zinc-500 transition-colors hover:bg-white/[0.04] hover:text-zinc-300"
          >
            <Brain className="h-3.5 w-3.5" />
            Memory
          </Link>
          <span className="mx-1.5 hidden font-mono text-[11px] text-zinc-600 sm:inline">
            {shortDate(new Date())}
          </span>
          <button
            onClick={() => setDrawerOpen((o) => !o)}
            className={clsx(
              'flex h-7 w-7 items-center justify-center rounded-md transition-colors',
              drawerOpen ? 'bg-white/[0.07] text-zinc-200' : 'text-zinc-500 hover:bg-white/[0.04] hover:text-zinc-300',
            )}
            title="Toggle conversation"
          >
            <MessageSquare className="h-4 w-4" />
          </button>
        </nav>
      </header>

      {/* ---- Body: workspace + conversation rail ---- */}
      <div className="flex min-h-0 flex-1">
        {/* Workspace column */}
        <div className="relative min-w-0 flex-1">
          <main className="h-full overflow-y-auto">
            <div className="mx-auto max-w-4xl px-8 pb-40 pt-12">
              <div className="mb-9">
                <p className="mb-2 font-mono text-[11px] uppercase tracking-[0.25em] text-zinc-600">
                  Personal OS
                </p>
                <h1 className="text-[28px] font-semibold leading-tight tracking-tight text-zinc-100">
                  {greeting()}.
                </h1>
                {subtitle && (
                  <p className="mt-2 text-sm text-zinc-500">{subtitle}</p>
                )}
              </div>

              {schema && <DynamicRenderer schema={schema} data={data} />}
            </div>
          </main>

          {/* Command bar — single input, stays within the workspace column */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 px-8 pb-6">
            <div className="pointer-events-auto mx-auto max-w-2xl">
              <div className="flex items-end gap-2 rounded-2xl border border-white/10 bg-[#141417]/90 px-3.5 py-2.5 shadow-2xl shadow-black/50 backdrop-blur-xl transition-colors focus-within:border-white/25">
                <span className="select-none pb-1 font-mono text-sm text-zinc-600">›</span>
                <textarea
                  ref={taRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={onKeyDown}
                  rows={1}
                  placeholder={chat.isStreaming ? 'Daemon is working…' : 'Ask Daemon, or log a workout…'}
                  disabled={chat.isStreaming}
                  className="max-h-[140px] min-h-[24px] flex-1 resize-none bg-transparent py-0.5 text-sm text-zinc-100 placeholder-zinc-600 focus:outline-none disabled:opacity-60"
                />
                <button
                  onClick={submit}
                  disabled={chat.isStreaming || !input.trim()}
                  className={clsx(
                    'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-all',
                    input.trim() && !chat.isStreaming
                      ? 'bg-zinc-100 text-zinc-900 hover:bg-white'
                      : 'bg-white/[0.06] text-zinc-600',
                  )}
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-2 text-center font-mono text-[10px] tracking-wide text-zinc-700">
                ↵ send   ·   ⇧↵ newline
              </p>
            </div>
          </div>
        </div>

        {/* Conversation rail */}
        <aside
          className={clsx(
            'shrink-0 overflow-hidden border-l border-white/[0.06] bg-[#0d0d10] transition-[width] duration-300 ease-out',
            drawerOpen ? 'w-full sm:w-[400px]' : 'w-0',
          )}
        >
          <div className="flex h-full w-full flex-col sm:w-[400px]">
            <div className="flex h-12 shrink-0 items-center justify-between border-b border-white/[0.06] px-4">
              <span className="font-mono text-[11px] uppercase tracking-widest text-zinc-500">
                Conversation
              </span>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => chat.clearMessages()}
                  disabled={chat.isStreaming}
                  className="flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] text-zinc-500 transition-colors hover:bg-white/[0.04] hover:text-zinc-300 disabled:opacity-40"
                  title="New conversation"
                >
                  <Plus className="h-3.5 w-3.5" />
                  New
                </button>
                <button
                  onClick={() => setDrawerOpen(false)}
                  className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-500 transition-colors hover:bg-white/[0.04] hover:text-zinc-300"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto">
              {chat.messages.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center px-6 text-center">
                  <p className="text-sm text-zinc-400">No conversation yet</p>
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-600">
                    Talk to Daemon from the command bar. It remembers what you tell it
                    and reshapes this workspace as you go.
                  </p>
                </div>
              ) : (
                <div className="py-3">
                  {chat.messages.map((m) => (
                    <MessageBubble key={m.id} message={m} />
                  ))}
                  <div ref={scrollRef} />
                </div>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}
