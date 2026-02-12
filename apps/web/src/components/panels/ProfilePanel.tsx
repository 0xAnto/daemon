import { useState, useEffect, useRef, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { User, Dumbbell, NotebookPen, CalendarDays, HeartPulse, Wallet, BookOpen, Bell, Grid3X3, Pencil, Trash2, Check, X, type LucideIcon } from 'lucide-react'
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
  refreshKey?: number
  initialProfile?: ProfileFact[]
  initialSkills?: (SkillInfo & { summary: string })[]
}

export function ProfilePanel({ className, refreshKey, initialProfile, initialSkills }: ProfilePanelProps) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [facts, setFacts] = useState<ProfileFact[]>(initialProfile ?? [])
  const [skills, setSkills] = useState<SkillInfo[]>(initialSkills ?? [])
  const [summaries, setSummaries] = useState<Record<string, string>>(() => {
    if (!initialSkills) return {}
    const map: Record<string, string> = {}
    for (const s of initialSkills) {
      if (s.summary) map[s.id] = s.summary
    }
    return map
  })
  const hasInitialData = useRef(!!initialProfile)

  // Populate from initial data when it arrives (async from parent)
  useEffect(() => {
    if (initialProfile && !hasInitialData.current) {
      setFacts(initialProfile)
      hasInitialData.current = true
    }
    if (initialSkills) {
      setSkills(initialSkills)
      const map: Record<string, string> = {}
      for (const s of initialSkills) {
        if (s.summary) map[s.id] = s.summary
      }
      setSummaries(map)
    }
  }, [initialProfile, initialSkills])

  // Refetch on refreshKey change (after chat activity), but skip the initial mount if we have initial data
  useEffect(() => {
    if (refreshKey === 0 && hasInitialData.current) return
    api.getProfile().then(setFacts).catch(() => {})
    api.getSkills().then((loadedSkills) => {
      setSkills(loadedSkills)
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
  }, [refreshKey])

  // Fact editing state
  const [editingFactId, setEditingFactId] = useState<string | null>(null)
  const [editFactValue, setEditFactValue] = useState('')
  const editFactRef = useRef<HTMLInputElement>(null)

  const startEditFact = useCallback((fact: ProfileFact) => {
    setEditingFactId(fact.id)
    setEditFactValue(fact.value)
    setTimeout(() => editFactRef.current?.focus(), 0)
  }, [])

  const saveEditFact = useCallback(async () => {
    if (!editingFactId) return
    const trimmed = editFactValue.trim()
    const existing = facts.find((f) => f.id === editingFactId)
    if (!trimmed || trimmed === existing?.value) {
      setEditingFactId(null)
      return
    }
    try {
      const updated = await api.updateProfileFact(editingFactId, trimmed)
      setFacts((prev) => prev.map((f) => (f.id === editingFactId ? { ...f, value: updated.value } : f)))
    } catch {
      // ignore
    }
    setEditingFactId(null)
  }, [editingFactId, editFactValue, facts])

  const deleteFact = useCallback(async (id: string) => {
    try {
      await api.deleteProfileFact(id)
      setFacts((prev) => prev.filter((f) => f.id !== id))
    } catch {
      // ignore
    }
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
          {user?.avatarUrl ? (
            <img src={user.avatarUrl} alt="" className="h-9 w-9 rounded-full object-cover shrink-0" />
          ) : (
            <div className="h-9 w-9 rounded-full bg-zinc-700 flex items-center justify-center shrink-0">
              <User className="h-4.5 w-4.5 text-zinc-300" />
            </div>
          )}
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
                    <div key={f.id} className="group flex items-baseline gap-2">
                      <span className="text-xs text-zinc-400 truncate shrink-0">{f.key.replace(/_/g, ' ')}</span>
                      <div className="flex-1 min-w-0 flex items-baseline justify-end gap-1">
                        {editingFactId === f.id ? (
                          <input
                            ref={editFactRef}
                            value={editFactValue}
                            onChange={(e) => setEditFactValue(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') saveEditFact()
                              if (e.key === 'Escape') setEditingFactId(null)
                            }}
                            onBlur={saveEditFact}
                            className="text-xs text-zinc-200 bg-zinc-800 border border-zinc-700 rounded px-1.5 py-0.5 w-full focus:outline-none focus:border-daemon-500"
                          />
                        ) : (
                          <>
                            <span className="text-xs text-zinc-200 font-medium truncate">{f.value}</span>
                            <button
                              onClick={() => startEditFact(f)}
                              className="p-0.5 rounded text-zinc-600 hover:text-zinc-300 opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
                              title="Edit"
                            >
                              <Pencil className="h-2.5 w-2.5" />
                            </button>
                            <button
                              onClick={() => deleteFact(f.id)}
                              className="p-0.5 rounded text-zinc-600 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
                              title="Delete"
                            >
                              <Trash2 className="h-2.5 w-2.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : null}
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
