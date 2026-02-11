import { useEffect, useState } from 'react'
import { NavLink } from 'react-router-dom'
import { MessageSquare, LayoutDashboard, Brain, Activity, Sparkles } from 'lucide-react'
import clsx from 'clsx'
import { api } from '@/lib/api'
import type { ProfileFact } from '@/types'

const navItems = [
  { to: '/', label: 'Chat', icon: MessageSquare },
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/memory', label: 'Memory', icon: Brain },
] as const

export function Sidebar() {
  const [profileFacts, setProfileFacts] = useState<ProfileFact[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api
      .getProfile()
      .then((facts) => setProfileFacts(facts.slice(0, 4)))
      .catch(() => setProfileFacts([]))
      .finally(() => setLoading(false))
  }, [])

  return (
    <aside className="flex h-full w-[260px] shrink-0 flex-col border-r border-zinc-800/60 bg-zinc-900/40 backdrop-blur-sm">
      {/* Logo */}
      <div className="flex items-center gap-2.5 px-5 py-5">
        <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-daemon-500 to-daemon-700 flex items-center justify-center shadow-lg shadow-daemon-900/40">
          <Sparkles className="h-4 w-4 text-white" />
        </div>
        <h1 className="text-lg font-semibold tracking-wide">
          <span className="bg-gradient-to-r from-daemon-300 to-daemon-500 bg-clip-text text-transparent">
            DAEMON
          </span>
        </h1>
      </div>

      {/* Navigation */}
      <nav className="flex flex-col gap-0.5 px-3 mt-1">
        {navItems.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              clsx(
                'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-all duration-200',
                isActive
                  ? 'bg-daemon-600/15 text-daemon-300 shadow-sm'
                  : 'text-zinc-400 hover:bg-zinc-800/60 hover:text-zinc-200'
              )
            }
          >
            <Icon className="h-4 w-4" />
            {label}
          </NavLink>
        ))}
      </nav>

      {/* Divider */}
      <div className="mx-5 my-4 border-t border-zinc-800/60" />

      {/* Profile Facts */}
      <div className="flex-1 overflow-y-auto px-4">
        <h3 className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-2 px-1">
          Profile
        </h3>
        {loading ? (
          <div className="space-y-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-10 rounded-lg bg-zinc-800/40 animate-pulse" />
            ))}
          </div>
        ) : profileFacts.length > 0 ? (
          <div className="space-y-1.5">
            {profileFacts.map((fact) => (
              <div
                key={fact.id}
                className="rounded-lg bg-zinc-800/30 border border-zinc-800/40 px-3 py-2"
              >
                <p className="text-[10px] text-zinc-500 uppercase tracking-wide">
                  {fact.category}
                </p>
                <p className="text-xs text-zinc-300 mt-0.5 truncate">
                  {fact.key}: <span className="text-zinc-100">{fact.value}</span>
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-zinc-600 px-1">No profile data yet. Start chatting!</p>
        )}
      </div>

      {/* Active Skills */}
      <div className="px-4 pb-4 pt-2">
        <div className="mx-1 mb-2 border-t border-zinc-800/60" />
        <h3 className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-2 px-1">
          Active Skills
        </h3>
        <div className="flex flex-wrap gap-1.5 px-1">
          <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500/10 border border-emerald-500/20 px-2 py-1 text-[11px] font-medium text-emerald-400">
            <Activity className="h-3 w-3" />
            Fitness
          </span>
        </div>
      </div>
    </aside>
  )
}
