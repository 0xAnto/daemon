import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { User, Dumbbell, NotebookPen, CalendarDays, HeartPulse, Wallet, BookOpen, Bell, Grid3X3, type LucideIcon } from 'lucide-react'
import clsx from 'clsx'
import { api } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import type { ProfileFact, SkillInfo } from '@/types'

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

interface ProfilePanelProps {
  className?: string
}

export function ProfilePanel({ className }: ProfilePanelProps) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [facts, setFacts] = useState<ProfileFact[]>([])
  const [skills, setSkills] = useState<SkillInfo[]>([])
  const [summaries, setSummaries] = useState<Record<string, string>>({})

  useEffect(() => {
    api.getProfile().then(setFacts).catch(() => {})
    api.getSkills().then((loadedSkills) => {
      setSkills(loadedSkills)
      // Fetch summaries for active skills
      const activeSkills = loadedSkills.filter((s) => s.status === 'active')
      Promise.all(
        activeSkills.map((s) =>
          api.getSkillSummary(s.id).then((summary) => [s.id, summary] as const)
        )
      ).then((results) => {
        const map: Record<string, string> = {}
        for (const [id, summary] of results) {
          if (summary) map[id] = summary
        }
        setSummaries(map)
      }).catch(() => {})
    }).catch(() => {})
  }, [])

  // Group facts by category
  const grouped = facts.reduce<Record<string, ProfileFact[]>>((acc, f) => {
    ;(acc[f.category] ??= []).push(f)
    return acc
  }, {})

  return (
    <div className={clsx('flex flex-col h-full overflow-y-auto', className)}>
      {/* User info */}
      <div className="px-4 py-4 border-b border-zinc-800/60">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-full bg-zinc-700 flex items-center justify-center shrink-0">
            <User className="h-4.5 w-4.5 text-zinc-300" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium text-zinc-200 truncate">{user?.name ?? 'User'}</p>
            <p className="text-xs text-zinc-500 truncate">{user?.email}</p>
          </div>
        </div>
      </div>

      {/* Profile facts */}
      <div className="px-4 py-3 flex-1">
        {Object.keys(grouped).length > 0 ? (
          <div className="space-y-4">
            {Object.entries(grouped).map(([category, items]) => (
              <div key={category}>
                <h4 className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-1.5">
                  {category}
                </h4>
                <div className="space-y-1">
                  {items.map((f) => (
                    <div key={f.id} className="flex justify-between items-baseline gap-2">
                      <span className="text-xs text-zinc-400 truncate">{f.key.replace(/_/g, ' ')}</span>
                      <span className="text-xs text-zinc-200 font-medium shrink-0">{f.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-zinc-600 italic">
            No profile data yet. Chat with Daemon to get started.
          </p>
        )}
      </div>

      {/* Skills nav */}
      <div className="px-4 py-3 border-t border-zinc-800/60">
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
        </div>
      </div>
    </div>
  )
}
