import { Routes, Route } from 'react-router-dom'
import { AuthProvider, useAuth } from '@/lib/auth'
import LoginPage from '@/pages/Login'
import CommandCenter from '@/pages/CommandCenter'
import Canvas from '@/pages/Canvas'
import MemoryPage from '@/pages/Memory'

function AuthenticatedApp() {
  return (
    <div className="flex h-full bg-zinc-950">
      <main className="flex-1 min-w-0">
        <Routes>
          <Route path="/" element={<CommandCenter />} />
          <Route path="/skill/:skillId" element={<Canvas />} />
          <Route path="/memory" element={<MemoryPage />} />
        </Routes>
      </main>
    </div>
  )
}

function AppRouter() {
  const { isAuthenticated, isLoading } = useAuth()

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center bg-zinc-950">
        <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-daemon-500 to-daemon-700 animate-pulse" />
      </div>
    )
  }

  if (!isAuthenticated) {
    return <LoginPage />
  }

  return <AuthenticatedApp />
}

export default function App() {
  return (
    <AuthProvider>
      <AppRouter />
    </AuthProvider>
  )
}
