import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { User, Clock, Dumbbell, Loader2, ArrowLeft } from 'lucide-react'
import clsx from 'clsx'
import { api } from '@/lib/api'
import type { ProfileFact, Episode, WorkoutRecord } from '@/types'

type Tab = 'profile' | 'episodes' | 'workouts'

const tabs: { id: Tab; label: string; icon: typeof User }[] = [
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'episodes', label: 'Episodes', icon: Clock },
  { id: 'workouts', label: 'Workouts', icon: Dumbbell },
]

function ImportanceBadge({ importance }: { importance: number }) {
  const level = importance >= 0.7 ? 'high' : importance >= 0.4 ? 'medium' : 'low'
  const colors = {
    high: 'bg-red-500/10 text-red-400 border-red-500/20',
    medium: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20',
    low: 'bg-zinc-500/10 text-zinc-400 border-zinc-500/20',
  }

  return (
    <span
      className={clsx(
        'inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-mono font-medium',
        colors[level]
      )}
    >
      {importance.toFixed(2)}
    </span>
  )
}

function ConfidenceBadge({ confidence }: { confidence: number }) {
  const pct = Math.round(confidence * 100)
  return (
    <span className="inline-flex items-center rounded-md border border-white/10 bg-white/[0.05] px-1.5 py-0.5 text-[10px] font-mono font-medium text-zinc-300">
      {pct}%
    </span>
  )
}

function formatDate(dateStr: string): string {
  try {
    const d = new Date(dateStr)
    return d.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return dateStr
  }
}

function ProfileTab({ facts }: { facts: ProfileFact[] }) {
  if (facts.length === 0) {
    return (
      <div className="p-8 text-center">
        <p className="text-sm text-zinc-500">No profile facts yet</p>
        <p className="text-xs text-zinc-600 mt-1">
          Daemon learns about you as you chat. Start a conversation!
        </p>
      </div>
    )
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-zinc-800/40">
            <th className="text-left px-5 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Category
            </th>
            <th className="text-left px-5 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Key
            </th>
            <th className="text-left px-5 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Value
            </th>
            <th className="text-left px-5 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Confidence
            </th>
            <th className="text-left px-5 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Source
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-800/30">
          {facts.map((fact) => (
            <tr key={fact.id} className="hover:bg-zinc-800/20 transition-colors">
              <td className="px-5 py-3">
                <span className="rounded-md bg-zinc-800/60 px-2 py-0.5 text-xs text-zinc-300 capitalize">
                  {fact.category}
                </span>
              </td>
              <td className="px-5 py-3 text-zinc-300 font-medium text-xs">{fact.key}</td>
              <td className="px-5 py-3 text-zinc-100 text-xs max-w-xs truncate">{fact.value}</td>
              <td className="px-5 py-3">
                <ConfidenceBadge confidence={fact.confidence} />
              </td>
              <td className="px-5 py-3 text-zinc-500 text-xs font-mono">{fact.source}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function EpisodesTab({ episodes }: { episodes: Episode[] }) {
  if (episodes.length === 0) {
    return (
      <div className="p-8 text-center">
        <p className="text-sm text-zinc-500">No episodic memories yet</p>
        <p className="text-xs text-zinc-600 mt-1">
          Memories are created automatically from your conversations
        </p>
      </div>
    )
  }

  return (
    <div className="divide-y divide-zinc-800/30">
      {episodes.map((ep) => (
        <div key={ep.id} className="px-5 py-4 hover:bg-zinc-800/10 transition-colors">
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1.5">
                <span className="rounded-md bg-zinc-800/60 px-2 py-0.5 text-[10px] text-zinc-400 uppercase tracking-wide">
                  {ep.type}
                </span>
                <ImportanceBadge importance={ep.importance} />
              </div>
              <p className="text-sm text-zinc-200 leading-relaxed">{ep.content}</p>
            </div>
            <span className="text-[10px] text-zinc-600 whitespace-nowrap shrink-0">
              {formatDate(ep.createdAt)}
            </span>
          </div>
        </div>
      ))}
    </div>
  )
}

function WorkoutsTab({ workouts }: { workouts: WorkoutRecord[] }) {
  if (workouts.length === 0) {
    return (
      <div className="p-8 text-center">
        <p className="text-sm text-zinc-500">No workouts logged</p>
        <p className="text-xs text-zinc-600 mt-1">
          Tell Daemon about your workouts to start tracking
        </p>
      </div>
    )
  }

  return (
    <div className="divide-y divide-zinc-800/30">
      {workouts.map((workout) => (
        <div key={workout.id} className="px-5 py-4 hover:bg-zinc-800/10 transition-colors">
          <div className="flex items-center justify-between mb-1.5">
            <div className="flex items-center gap-2">
              <Dumbbell className="h-3.5 w-3.5 text-daemon-400" />
              <span className="text-sm font-medium text-zinc-200 capitalize">
                {String(workout.data?.type ?? 'workout')}
              </span>
            </div>
            <span className="text-[10px] text-zinc-600">
              {formatDate(String(workout.data?.date ?? workout.createdAt ?? ''))}
            </span>
          </div>
          <div className="flex items-center gap-4 text-xs text-zinc-400 font-mono ml-5">
            <span>{workout.data?.duration_min ?? 0} min</span>
            {workout.data?.distance_km && <span>{workout.data.distance_km} km</span>}
            {workout.data?.pace_per_km && <span>{workout.data.pace_per_km}/km</span>}
          </div>
          {workout.data?.notes && (
            <p className="text-xs text-zinc-500 mt-1.5 ml-5">{String(workout.data.notes)}</p>
          )}
        </div>
      ))}
    </div>
  )
}

export default function MemoryPage() {
  const [activeTab, setActiveTab] = useState<Tab>('profile')
  const [profileFacts, setProfileFacts] = useState<ProfileFact[]>([])
  const [episodes, setEpisodes] = useState<Episode[]>([])
  const [workouts, setWorkouts] = useState<WorkoutRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setLoading(true)
    setError(null)

    Promise.all([api.getProfile(), api.getEpisodes(), api.getWorkouts()])
      .then(([facts, eps, wks]) => {
        setProfileFacts(facts)
        setEpisodes(eps)
        setWorkouts(wks)
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [])

  return (
    <div className="h-full overflow-y-auto">
      {/* Menu bar */}
      <header className="sticky top-0 z-10 flex h-12 items-center gap-3 border-b border-white/[0.06] bg-[#0b0b0d]/80 px-5 backdrop-blur-md">
        <Link
          to="/"
          className="flex items-center gap-1.5 rounded-md px-2 py-1 font-mono text-[11px] uppercase tracking-wider text-zinc-500 transition-colors hover:bg-white/[0.04] hover:text-zinc-300"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Workspace
        </Link>
        <span className="text-white/15">/</span>
        <span className="font-mono text-[11px] uppercase tracking-widest text-zinc-300">memory</span>
      </header>

      <div className="mx-auto max-w-5xl px-8 py-10">
        <div className="mb-8">
          <p className="mb-2 font-mono text-[11px] uppercase tracking-[0.25em] text-zinc-600">
            What Daemon remembers
          </p>
          <h1 className="text-[26px] font-semibold tracking-tight text-zinc-100">Memory</h1>
        </div>

        {/* Tabs */}
        <div className="mb-4 flex w-fit items-center gap-1 rounded-xl border border-white/[0.06] bg-white/[0.02] p-1">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              className={clsx(
                'flex items-center gap-2 rounded-lg px-4 py-1.5 text-sm font-medium transition-all duration-200',
                activeTab === id
                  ? 'bg-white/[0.07] text-zinc-100'
                  : 'text-zinc-500 hover:text-zinc-300'
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
              <span
                className={clsx(
                  'rounded-full px-1.5 py-0.5 font-mono text-[10px] tabular-nums',
                  activeTab === id ? 'bg-white/10 text-zinc-300' : 'bg-white/[0.04] text-zinc-600'
                )}
              >
                {id === 'profile'
                  ? profileFacts.length
                  : id === 'episodes'
                    ? episodes.length
                    : workouts.length}
              </span>
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="overflow-hidden rounded-2xl border border-white/[0.07] bg-white/[0.02]">
          {loading ? (
            <div className="flex items-center justify-center p-12">
              <Loader2 className="h-5 w-5 text-zinc-500 animate-spin" />
              <span className="text-sm text-zinc-500 ml-2">Loading memory...</span>
            </div>
          ) : error ? (
            <div className="p-8 text-center">
              <p className="text-sm text-red-400">Failed to load memory</p>
              <p className="text-xs text-zinc-500 mt-1">{error}</p>
            </div>
          ) : (
            <>
              {activeTab === 'profile' && <ProfileTab facts={profileFacts} />}
              {activeTab === 'episodes' && <EpisodesTab episodes={episodes} />}
              {activeTab === 'workouts' && <WorkoutsTab workouts={workouts} />}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
