import { useState, useCallback, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Sparkles, Brain, LogOut, PanelLeft, PanelRight } from 'lucide-react'
import { Panel, Group, Separator, useDefaultLayout } from 'react-resizable-panels'
import type { PanelImperativeHandle, PanelSize } from 'react-resizable-panels'
import { useAuth } from '@/lib/auth'
import { ChatMain } from '@/components/chat/ChatMain'
import { ProfilePanel } from '@/components/panels/ProfilePanel'
import { ContextPanel } from '@/components/panels/ContextPanel'
import { NotificationBell } from '@/components/notifications/NotificationBell'

export default function CommandCenter() {
  const { user, logout } = useAuth()
  const [refreshKey, setRefreshKey] = useState(0)
  const [leftPanel, setLeftPanel] = useState<PanelImperativeHandle | null>(null)
  const [rightPanel, setRightPanel] = useState<PanelImperativeHandle | null>(null)
  const [leftCollapsed, setLeftCollapsed] = useState(false)
  const [rightCollapsed, setRightCollapsed] = useState(false)

  const { defaultLayout, onLayoutChange, onLayoutChanged } = useDefaultLayout({
    id: 'command-center',
    panelIds: ['left', 'center', 'right'],
    storage: localStorage,
  })

  const handleChatActivity = useCallback(() => {
    setRefreshKey((k) => k + 1)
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

  // Auto-collapse panels on small screens
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1024px)')
    const handle = (e: MediaQueryListEvent | MediaQueryList) => {
      if (e.matches) {
        leftPanel?.collapse()
        rightPanel?.collapse()
      }
    }
    handle(mq)
    mq.addEventListener('change', handle)
    return () => mq.removeEventListener('change', handle)
  }, [leftPanel, rightPanel])

  return (
    <div className="flex h-full flex-col bg-zinc-950">
      {/* Top bar */}
      <header className="flex items-center justify-between border-b border-zinc-800/60 bg-zinc-950/80 backdrop-blur-sm px-5 py-2.5 shrink-0">
        <div className="flex items-center gap-2.5">
          <button
            onClick={toggleLeft}
            className="flex items-center justify-center h-7 w-7 rounded-lg text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800/60 transition-colors"
            title={leftCollapsed ? 'Show profile panel' : 'Hide profile panel'}
          >
            <PanelLeft className="h-4 w-4" />
          </button>
          <div className="h-7 w-7 rounded-lg bg-gradient-to-br from-daemon-500 to-daemon-700 flex items-center justify-center shadow-lg shadow-daemon-900/40">
            <Sparkles className="h-3.5 w-3.5 text-white" />
          </div>
          <span className="text-base font-semibold tracking-wide">
            <span className="bg-gradient-to-r from-daemon-300 to-daemon-500 bg-clip-text text-transparent">
              DAEMON
            </span>
          </span>
        </div>

        <div className="flex items-center gap-1">
          <NotificationBell />
          <Link
            to="/memory"
            className="flex items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-300 rounded-lg px-2.5 py-1.5 hover:bg-zinc-800/60 transition-colors"
          >
            <Brain className="h-3.5 w-3.5" />
            Memory
          </Link>
          <button
            onClick={logout}
            className="flex items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-300 rounded-lg px-2.5 py-1.5 hover:bg-zinc-800/60 transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
          <button
            onClick={toggleRight}
            className="flex items-center justify-center h-7 w-7 rounded-lg text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800/60 transition-colors"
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
          {/* Left panel — Profile & Skills */}
          <Panel
            id="left"
            defaultSize={18}
            minSize={12}
            collapsible
            collapsedSize={0}
            panelRef={setLeftPanel}
            onResize={handleLeftResize}
          >
            <aside className="h-full border-r border-zinc-800/60 bg-zinc-900/30">
              <ProfilePanel />
            </aside>
          </Panel>

          <Separator className="w-[3px] bg-zinc-800/40 hover:bg-daemon-500/40 active:bg-daemon-500/60 transition-colors cursor-col-resize" />

          {/* Center — Chat (primary) */}
          <Panel id="center" defaultSize={62} minSize={30}>
            <main className="h-full">
              <ChatMain
                userName={user?.name}
                onActivity={handleChatActivity}
              />
            </main>
          </Panel>

          <Separator className="w-[3px] bg-zinc-800/40 hover:bg-daemon-500/40 active:bg-daemon-500/60 transition-colors cursor-col-resize" />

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
            <aside className="h-full border-l border-zinc-800/60 bg-zinc-900/30">
              <ContextPanel refreshKey={refreshKey} />
            </aside>
          </Panel>
        </Group>
      </div>
    </div>
  )
}
