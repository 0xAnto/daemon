import { lazy, Suspense, useState } from 'react'
import { Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { AppSidebar } from '@/components/app-sidebar'
import { CoachPanel } from '@/components/coach/coach-panel'
import { ImportProvider } from '@/components/import/import-provider'
import { LoadingState } from '@/components/page'
import { ThemeProvider } from '@/components/theme-provider'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { ChatProvider } from '@/lib/use-chat'
import { CoachProvider, useCoach } from '@/lib/use-coach'
import { useMedia } from '@/lib/use-media'
import Coach from '@/pages/Coach'
import Memory from '@/pages/Memory'
import Plan from '@/pages/Plan'
import Review from '@/pages/Review'
import RunDetail from '@/pages/RunDetail'
import Runs from '@/pages/Runs'
import Today from '@/pages/Today'

const Progress = lazy(() => import('@/pages/Progress'))

function Shell() {
  const { isOpen: isCoachOpen, setOpen: setCoachOpen, isDocked } = useCoach()
  const [isNavOpen, setIsNavOpen] = useState(!document.cookie.includes('sidebar_state=false'))
  // On a narrow screen, there is space for the full navigation or the coach, but not for both.
  const isTight = !useMedia('(min-width: 1280px)') && isDocked

  return (
    <SidebarProvider
      open={isNavOpen && !(isTight && isCoachOpen)}
      onOpenChange={(open) => {
        setIsNavOpen(open)
        if (open && isTight) setCoachOpen(false)
      }}
      style={{ '--sidebar-width': '13rem' } as React.CSSProperties}
      // Without this, the week board changes its layout two times while the navigation closes.
      className={isTight ? '[&_[data-slot^=sidebar-]]:transition-none!' : undefined}
    >
      <a
        href="#content"
        className="sr-only z-50 rounded-md bg-background focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:px-4 focus:py-2"
      >
        Skip to content
      </a>
      <AppSidebar />
      <SidebarInset id="content" tabIndex={-1} className="h-dvh min-w-0 overflow-hidden outline-none">
        <Suspense
          fallback={
            <div className="p-6">
              <LoadingState />
            </div>
          }
        >
          <Outlet />
        </Suspense>
      </SidebarInset>
      <CoachPanel />
    </SidebarProvider>
  )
}

export default function App() {
  return (
    <ThemeProvider>
      <TooltipProvider delayDuration={300}>
        <ChatProvider>
          <CoachProvider>
            <ImportProvider>
              <Routes>
                <Route element={<Shell />}>
                  <Route path="/" element={<Today />} />
                  <Route path="/chat/:sessionId" element={<Coach />} />
                  <Route path="/plan" element={<Plan />} />
                  <Route path="/plan/review/:week" element={<Review />} />
                  <Route path="/progress" element={<Progress />} />
                  <Route path="/dashboard" element={<Navigate to="/progress" replace />} />
                  <Route path="/memory" element={<Memory />} />
                  <Route path="/runs" element={<Runs />} />
                  <Route path="/runs/:runId" element={<RunDetail />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Route>
              </Routes>
            </ImportProvider>
          </CoachProvider>
        </ChatProvider>
        <Toaster position="top-center" />
      </TooltipProvider>
    </ThemeProvider>
  )
}
