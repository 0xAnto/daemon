import { useState, useEffect, useRef } from 'react'
import { Sparkles, Eye, EyeOff } from 'lucide-react'
import { useAuth } from '@/lib/auth'

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: { client_id: string; callback: (response: { credential: string }) => void }) => void
          renderButton: (element: HTMLElement, config: { theme: string; size: string; width: number; text: string }) => void
        }
      }
    }
  }
}

export default function LoginPage() {
  const { login, register, loginWithGoogle } = useAuth()
  const [isRegister, setIsRegister] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const googleBtnRef = useRef<HTMLDivElement>(null)

  // Load Google Identity Services
  useEffect(() => {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID
    if (!clientId) return

    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    script.defer = true
    script.onload = () => {
      if (window.google && googleBtnRef.current) {
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: async (response: { credential: string }) => {
            setError('')
            setLoading(true)
            try {
              await loginWithGoogle(response.credential)
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Google sign-in failed')
            } finally {
              setLoading(false)
            }
          },
        })
        window.google.accounts.id.renderButton(googleBtnRef.current, {
          theme: 'filled_black',
          size: 'large',
          width: 320,
          text: 'continue_with',
        })
      }
    }
    document.head.appendChild(script)
    return () => { script.remove() }
  }, [loginWithGoogle])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      if (isRegister) {
        await register(email, password, name)
      } else {
        await login(email, password)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-950 px-4 relative overflow-hidden">
      {/* Subtle radial gradient behind the card */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-daemon-500/[0.04] rounded-full blur-[120px]" />
      </div>

      <div className="w-full max-w-sm relative z-10">
        {/* Branding */}
        <div className="flex flex-col items-center mb-10">
          <div className="h-14 w-14 rounded-2xl bg-gradient-to-br from-daemon-400 to-daemon-700 flex items-center justify-center shadow-lg shadow-daemon-900/50 mb-5 ring-1 ring-daemon-500/20">
            <Sparkles className="h-7 w-7 text-white" />
          </div>
          <h1 className="text-2xl font-bold tracking-[0.2em] uppercase">
            <span className="bg-gradient-to-r from-daemon-300 via-daemon-400 to-daemon-600 bg-clip-text text-transparent">
              DAEMON
            </span>
          </h1>
          <p className="text-[13px] text-zinc-500 mt-1.5 tracking-wide">Personal AI Operating System</p>
        </div>

        {/* Form card */}
        <div className="rounded-xl border border-zinc-800/60 bg-zinc-900/70 backdrop-blur-sm p-6 shadow-2xl shadow-black/30">
          <h2 className="text-lg font-semibold text-zinc-100 mb-1">
            {isRegister ? 'Create Account' : 'Sign In'}
          </h2>
          <p className="text-xs text-zinc-500 mb-5">
            {isRegister
              ? 'Create an account to get started'
              : 'Sign in to your account'}
          </p>

          {/* Google Sign-In */}
          {import.meta.env.VITE_GOOGLE_CLIENT_ID && (
            <>
              <div ref={googleBtnRef} className="flex justify-center mb-4" />
              <div className="flex items-center gap-3 mb-4">
                <div className="flex-1 h-px bg-zinc-800/80" />
                <span className="text-[10px] text-zinc-600 uppercase tracking-widest">or</span>
                <div className="flex-1 h-px bg-zinc-800/80" />
              </div>
            </>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {isRegister && (
              <div>
                <label className="block text-[11px] font-medium text-zinc-400 mb-1.5 uppercase tracking-wider">Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                  required={isRegister}
                  className="w-full rounded-lg border border-zinc-700/60 bg-zinc-800/50 px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-600 focus:border-daemon-500/40 focus:outline-none focus:ring-1 focus:ring-daemon-500/20 focus:bg-zinc-800/70 transition-all duration-200"
                />
              </div>
            )}

            <div>
              <label className="block text-[11px] font-medium text-zinc-400 mb-1.5 uppercase tracking-wider">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                required
                className="w-full rounded-lg border border-zinc-700/60 bg-zinc-800/50 px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-600 focus:border-daemon-500/40 focus:outline-none focus:ring-1 focus:ring-daemon-500/20 focus:bg-zinc-800/70 transition-all duration-200"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-zinc-400 mb-1.5 uppercase tracking-wider">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  minLength={6}
                  className="w-full rounded-lg border border-zinc-700/60 bg-zinc-800/50 px-3.5 py-2.5 pr-10 text-sm text-zinc-100 placeholder-zinc-600 focus:border-daemon-500/40 focus:outline-none focus:ring-1 focus:ring-daemon-500/20 focus:bg-zinc-800/70 transition-all duration-200"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300 transition-colors"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {error && (
              <p className="text-xs text-red-400 bg-red-500/8 border border-red-500/15 rounded-lg px-3 py-2">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-gradient-to-b from-daemon-500 to-daemon-600 px-4 py-2.5 text-sm font-medium text-white hover:from-daemon-400 hover:to-daemon-500 disabled:opacity-40 disabled:cursor-not-allowed transition-all duration-200 shadow-md shadow-daemon-900/40 mt-1"
            >
              {loading ? 'Loading...' : isRegister ? 'Create Account' : 'Sign In'}
            </button>
          </form>

          <div className="mt-5 text-center">
            <button
              onClick={() => {
                setIsRegister(!isRegister)
                setError('')
              }}
              className="text-xs text-zinc-500 hover:text-daemon-400 transition-colors duration-200"
            >
              {isRegister
                ? 'Already have an account? Sign in'
                : "Don't have an account? Create one"}
            </button>
          </div>
        </div>

        {/* Demo hint */}
        <p className="text-center text-[10px] text-zinc-700 mt-5 tracking-wide">
          Demo: demo@daemon.ai / demo1234
        </p>
      </div>
    </div>
  )
}
