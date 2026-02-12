import { useState, useCallback, useEffect, useRef } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Sparkles, Brain, CreditCard, LogOut, PanelLeft, PanelRight, Plus, Trash2, MessageSquare, User, Check, X, Dumbbell, NotebookPen, CalendarDays, HeartPulse, Wallet, BookOpen, Bell, Grid3X3, type LucideIcon } from 'lucide-react'
import { Panel, Group, Separator, useDefaultLayout } from 'react-resizable-panels'
import type { PanelImperativeHandle, PanelSize } from 'react-resizable-panels'
import clsx from 'clsx'
import { useAuth } from '@/lib/auth'
import { api } from '@/lib/api'
import { useChat } from '@/lib/use-chat'
import { ChatMain } from '@/components/chat/ChatMain'
import { ContextPanel } from '@/components/panels/ContextPanel'
import { NotificationBell } from '@/components/notifications/NotificationBell'
import type { ProfileFact, SkillInfo, WorkoutRecord, TrainingPlan, Session } from '@/types'

const skillIcons: Record<string, LucideIcon> = {
  dumbbell: Dumbbell,
  'notebook-pen': NotebookPen,
  'calendar-days': CalendarDays,
  'heart-pulse': HeartPulse,
  wallet: Wallet,
  'book-open': BookOpen,
  bell: Bell,
  'grid-3x3': Grid3X3,
}

interface InitialData {
  profile: ProfileFact[]
  skills: (SkillInfo & { summary: string })[]
  workoutStats: Record<string, unknown>
  recentWorkouts: WorkoutRecord[]
  trainingPlans: TrainingPlan[]
  unreadNotifications: number
}

function timeAgo(dateStr: string): string {
  const now = Date.now()
  const then = new Date(dateStr).getTime()
  const diff = now - then
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d ago`
  return new Date(dateStr).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export default function CommandCenter() {
  const { user, logout, updateUser } = useAuth()
  const navigate = useNavigate()
  const chat = useChat()
  const [refreshKey, setRefreshKey] = useState(0)
  const [initialData, setInitialData] = useState<InitialData | null>(null)
  const initialDataFetched = useRef(false)
  const [leftPanel, setLeftPanel] = useState<PanelImperativeHandle | null>(null)
  const [rightPanel, setRightPanel] = useState<PanelImperativeHandle | null>(null)
  const [leftCollapsed, setLeftCollapsed] = useState(false)
  const [rightCollapsed, setRightCollapsed] = useState(false)

  // Session list state
  const [sessions, setSessions] = useState<Session[]>([])
  const [deletingId, setDeletingId] = useState<string | null>(null)

  // Skills state
  const [skills, setSkills] = useState<SkillInfo[]>([])
  const [summaries, setSummaries] = useState<Record<string, string>>({})

  // User name editing
  const [isEditingName, setIsEditingName] = useState(false)
  const [editName, setEditName] = useState('')
  const nameInputRef = useRef<HTMLInputElement>(null)

  const { defaultLayout, onLayoutChange, onLayoutChanged } = useDefaultLayout({
    id: 'command-center-v2',
    panelIds: ['left', 'center', 'right'],
    storage: localStorage,
  })

  const handleChatActivity = useCallback(() => {
    setRefreshKey((k) => k + 1)
    // Refresh session list after chat activity
    api.getSessions().then(setSessions).catch(() => {})
  }, [])

  // Fetch consolidated initial data once on mount
  useEffect(() => {
    if (initialDataFetched.current) return
    initialDataFetched.current = true
    api.getInitialData().then((data) => {
      setInitialData(data)
      if (data.skills) {
        setSkills(data.skills)
        const map: Record<string, string> = {}
        for (const s of data.skills) {
          if (s.summary) map[s.id] = s.summary
        }
        setSummaries(map)
      }
    }).catch(() => {})
    api.getSessions().then(setSessions).catch(() => {})
  }, [])

  const toggleLeft = useCallback(() => {
    if (!leftPanel) return
    if (leftPanel.isCollapsed()) {
      leftPanel.expand()
    } else {
      leftPanel.collapse()
    }
  }, [leftPanel])

  const toggleRight = useCallback(() => {
    if (!rightPanel) return
    if (rightPanel.isCollapsed()) {
      rightPanel.expand()
    } else {
      rightPanel.collapse()
    }
  }, [rightPanel])

  // Track collapsed state via onResize
  const handleLeftResize = useCallback((size: PanelSize) => {
    setLeftCollapsed(size.asPercentage === 0)
  }, [])

  const handleRightResize = useCallback((size: PanelSize) => {
    setRightCollapsed(size.asPercentage === 0)
  }, [])

  // Auto-collapse panels when screen shrinks below 1024px (only on change, not mount)
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1024px)')
    const handle = (e: MediaQueryListEvent) => {
      if (e.matches) {
        leftPanel?.collapse()
        rightPanel?.collapse()
      }
    }
    mq.addEventListener('change', handle)
    return () => mq.removeEventListener('change', handle)
  }, [leftPanel, rightPanel])

  // Session management
  const handleNewChat = useCallback(() => {
    chat.clearMessages()
    api.getSessions().then(setSessions).catch(() => {})
  }, [chat])

  const handleDeleteSession = useCallback(async (id: string) => {
    try {
      await api.deleteSession(id)
      setSessions((prev) => prev.filter((s) => s.session_id !== id))
      // If we deleted the active session, start a new one
      if (id === chat.sessionId) {
        chat.clearMessages()
      }
    } finally {
      setDeletingId(null)
    }
  }, [chat])

  const handleSwitchSession = useCallback((id: string) => {
    chat.switchSession(id)
  }, [chat])

  // User name editing
  const startEditingName = useCallback(() => {
    setEditName(user?.name ?? '')
    setIsEditingName(true)
    setTimeout(() => nameInputRef.current?.focus(), 0)
  }, [user?.name])

  const saveName = useCallback(async () => {
    const trimmed = editName.trim()
    if (!trimmed || trimmed === user?.name) {
      setIsEditingName(false)
      return
    }
    try {
      const updated = await api.updateMe(trimmed)
      updateUser(updated)
    } catch {
      // ignore
    }
    setIsEditingName(false)
  }, [editName, user?.name, updateUser])

  return (
    <div className="flex h-full flex-col bg-zinc-950">
      {/* Top bar */}
      <header className="flex items-center justify-between border-b border-zinc-800/50 bg-zinc-950/90 backdrop-blur-md px-5 py-2.5 shrink-0">
        <div className="flex items-center gap-2.5">
          <button
            onClick={toggleLeft}
            className="flex items-center justify-center h-7 w-7 rounded-lg text-zinc-600 hover:text-zinc-300 hover:bg-zinc-800/50 transition-all duration-200"
            title={leftCollapsed ? 'Show sidebar' : 'Hide sidebar'}
          >
            <PanelLeft className="h-4 w-4" />
          </button>
          <div className="h-7 w-7 rounded-lg bg-gradient-to-br from-daemon-400 to-daemon-700 flex items-center justify-center shadow-lg shadow-daemon-900/40 ring-1 ring-daemon-500/20">
            <Sparkles className="h-3.5 w-3.5 text-white" />
          </div>
          <span className="text-sm font-semibold tracking-wide">
            <span className="bg-gradient-to-r from-daemon-300 to-daemon-500 bg-clip-text text-transparent">DAEMON</span>
          </span>
        </div>

        <div className="flex items-center gap-0.5">
          <NotificationBell />
          <Link
            to="/memory"
            className="flex items-center gap-1.5 text-xs text-zinc-500 hover:text-daemon-400 rounded-lg px-2.5 py-1.5 hover:bg-zinc-800/40 transition-all duration-200"
          >
            <Brain className="h-3.5 w-3.5" />
            Memory
          </Link>
          <Link
            to="/billing"
            className="flex items-center gap-1.5 text-xs text-zinc-500 hover:text-daemon-400 rounded-lg px-2.5 py-1.5 hover:bg-zinc-800/40 transition-all duration-200"
          >
            <CreditCard className="h-3.5 w-3.5" />
            Billing
          </Link>
          <button
            onClick={logout}
            className="flex items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-300 rounded-lg px-2.5 py-1.5 hover:bg-zinc-800/40 transition-all duration-200"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
          <button
            onClick={toggleRight}
            className="flex items-center justify-center h-7 w-7 rounded-lg text-zinc-600 hover:text-zinc-300 hover:bg-zinc-800/50 transition-all duration-200"
            title={rightCollapsed ? 'Show context panel' : 'Hide context panel'}
          >
            <PanelRight className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Three-column resizable layout */}
      <div className="flex-1 min-h-0">
        <Group
          orientation="horizontal"
          defaultLayout={defaultLayout ?? { left: 18, center: 62, right: 20 }}
          onLayoutChange={onLayoutChange}
          onLayoutChanged={onLayoutChanged}
        >
          {/* Left panel — User + Sessions */}
          <Panel
            id="left"
            defaultSize={18}
            minSize={12}
            collapsible
            collapsedSize={0}
            panelRef={setLeftPanel}
            onResize={handleLeftResize}
          >
            <aside className="h-full border-r border-zinc-800/60 bg-zinc-900/50 flex flex-col">
              {/* User info — editable name */}
              <div className="px-4 py-4 border-b border-zinc-800/60 shrink-0">
                <div className="flex items-center gap-3">
                  {user?.avatarUrl ? (
                    <img src={user.avatarUrl} alt="" className="h-9 w-9 rounded-full object-cover shrink-0" />
                  ) : (
                    <div className="h-9 w-9 rounded-full bg-zinc-700 flex items-center justify-center shrink-0">
                      <User className="h-4.5 w-4.5 text-zinc-300" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    {isEditingName ? (
                      <div className="flex items-center gap-1">
                        <input
                          ref={nameInputRef}
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') saveName()
                            if (e.key === 'Escape') setIsEditingName(false)
                          }}
                          onBlur={saveName}
                          className="text-sm font-medium text-zinc-200 bg-zinc-800 border border-zinc-700 rounded px-1.5 py-0.5 w-full focus:outline-none focus:border-daemon-500"
                        />
                      </div>
                    ) : (
                      <p
                        className="text-sm font-medium text-zinc-200 truncate cursor-pointer hover:text-daemon-400 transition-colors"
                        onClick={startEditingName}
                        title="Click to edit name"
                      >
                        {user?.name ?? 'User'}
                      </p>
                    )}
                    <p className="text-xs text-zinc-500 truncate">{user?.email}</p>
                  </div>
                </div>
              </div>

              {/* Resizable sessions + skills */}
              <div className="flex-1 min-h-0">
                <Group orientation="vertical">
                  {/* Sessions panel */}
                  <Panel id="sidebar-sessions" defaultSize={65} minSize={20}>
                    <div className="flex flex-col h-full">
                      {/* New chat button */}
                      <div className="px-3 pt-3 pb-1 shrink-0">
                        <button
                          onClick={handleNewChat}
                          className="flex items-center gap-2 w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-300 hover:bg-zinc-800 hover:text-zinc-100 transition-colors"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          New chat
                        </button>
                      </div>

                      {/* Session list */}
                      <div className="flex-1 overflow-y-auto px-2 py-2 space-y-0.5">
                        {sessions.map((s) => {
                          const isActive = s.session_id === chat.sessionId
                          const preview = s.title || s.first_message || 'Empty conversation'
                          return (
                            <div
                              key={s.session_id}
                              className={clsx(
                                'group flex items-start gap-2 rounded-lg px-2.5 py-2 cursor-pointer transition-colors text-xs',
                                isActive
                                  ? 'bg-zinc-800/80 text-zinc-100'
                                  : 'text-zinc-400 hover:bg-zinc-800/40 hover:text-zinc-200'
                              )}
                              onClick={() => handleSwitchSession(s.session_id)}
                            >
                              <MessageSquare className="h-3.5 w-3.5 mt-0.5 shrink-0 opacity-50" />
                              <div className="min-w-0 flex-1">
                                <p className="truncate leading-snug">{preview}</p>
                                <p className="text-[10px] text-zinc-600 mt-0.5">
                                  {timeAgo(s.last_message_at)}
                                  {Number(s.message_count) > 0 && ` · ${s.message_count} msgs`}
                                </p>
                              </div>
                              {deletingId === s.session_id ? (
                                <div className="flex items-center gap-0.5 shrink-0">
                                  <button
                                    onClick={(e) => { e.stopPropagation(); handleDeleteSession(s.session_id) }}
                                    className="p-0.5 rounded text-red-400 hover:text-red-300 hover:bg-red-500/10"
                                    title="Confirm delete"
                                  >
                                    <Check className="h-3 w-3" />
                                  </button>
                                  <button
                                    onClick={(e) => { e.stopPropagation(); setDeletingId(null) }}
                                    className="p-0.5 rounded text-zinc-500 hover:text-zinc-300"
                                    title="Cancel"
                                  >
                                    <X className="h-3 w-3" />
                                  </button>
                                </div>
                              ) : (
                                <button
                                  onClick={(e) => { e.stopPropagation(); setDeletingId(s.session_id) }}
                                  className="p-0.5 rounded text-zinc-600 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
                                  title="Delete session"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              )}
                            </div>
                          )
                        })}
                        {sessions.length === 0 && (
                          <p className="text-[10px] text-zinc-600 text-center py-4">No conversations yet</p>
                        )}
                      </div>
                    </div>
                  </Panel>

                  <Separator className="h-[3px] bg-zinc-800/40 hover:bg-daemon-500/30 active:bg-daemon-500/50 transition-colors cursor-row-resize" />

                  {/* Skills panel */}
                  <Panel id="sidebar-skills" defaultSize={35} minSize={10} collapsible collapsedSize={0}>
                    <div className="h-full overflow-y-auto px-4 py-3">
                      <h4 className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-2">
                        Skills
                      </h4>
                      <div className="space-y-0.5">
                        {skills.map((skill) => {
                          const Icon = skillIcons[skill.icon] || Dumbbell
                          const summary = summaries[skill.id]
                          return (
                            <button
                              key={skill.id}
                              onClick={() => navigate(`/skill/${skill.id}`)}
                              className="flex items-start gap-2 w-full text-left px-2 py-1.5 rounded-lg text-xs text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/60 transition-colors"
                            >
                              <Icon className="h-3.5 w-3.5 mt-0.5 shrink-0" style={{ color: skill.color }} />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1">
                                  <span>{skill.name}</span>
                                  {skill.status === 'active' && (
                                    <span className="ml-auto h-1.5 w-1.5 rounded-full bg-emerald-400 shrink-0" />
                                  )}
                                </div>
                                {summary && (
                                  <p className="text-[10px] text-zinc-600 truncate">{summary}</p>
                                )}
                              </div>
                            </button>
                          )
                        })}
                        {skills.length === 0 && (
                          <p className="text-[10px] text-zinc-600 text-center py-2">No skills loaded</p>
                        )}
                      </div>
                    </div>
                  </Panel>
                </Group>
              </div>
            </aside>
          </Panel>

          <Separator className="w-[3px] bg-zinc-800/40 hover:bg-daemon-500/30 active:bg-daemon-500/50 transition-colors cursor-col-resize" />

          {/* Center — Chat (primary) */}
          <Panel id="center" defaultSize={62} minSize={30}>
            <main className="h-full">
              <ChatMain
                userName={user?.name}
                onActivity={handleChatActivity}
                chat={chat}
              />
            </main>
          </Panel>

          <Separator className="w-[3px] bg-zinc-800/40 hover:bg-daemon-500/30 active:bg-daemon-500/50 transition-colors cursor-col-resize" />

          {/* Right panel — Context */}
          <Panel
            id="right"
            defaultSize={20}
            minSize={15}
            collapsible
            collapsedSize={0}
            panelRef={setRightPanel}
            onResize={handleRightResize}
          >
            <aside className="h-full border-l border-zinc-800/60 bg-zinc-900/50">
              <ContextPanel
                refreshKey={refreshKey}
                initialData={initialData ? {
                  workoutStats: initialData.workoutStats,
                  recentWorkouts: initialData.recentWorkouts,
                  trainingPlans: initialData.trainingPlans,
                  profile: initialData.profile,
                } : undefined}
              />
            </aside>
          </Panel>
        </Group>
      </div>
    </div>
  )
}
