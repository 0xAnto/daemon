import clsx from 'clsx'
import { Pin, Clock } from 'lucide-react'

interface NoteCardProps {
  title: string
  content: string
  tags?: string[]
  mood?: string
  created_at: string
  updated_at?: string
  pinned?: boolean
  className?: string
}

function formatRelativeTime(dateStr: string): string {
  const date = new Date(dateStr)
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffMins = Math.floor(diffMs / 60000)
  const diffHours = Math.floor(diffMins / 60)
  const diffDays = Math.floor(diffHours / 24)

  if (diffMins < 1) return 'just now'
  if (diffMins < 60) return `${diffMins}m ago`
  if (diffHours < 24) return `${diffHours}h ago`
  if (diffDays < 7) return `${diffDays}d ago`
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

const tagColors = [
  'bg-amber-500/10 text-amber-400 border-amber-500/20',
  'bg-rose-500/10 text-rose-400 border-rose-500/20',
  'bg-cyan-500/10 text-cyan-400 border-cyan-500/20',
  'bg-violet-500/10 text-violet-400 border-violet-500/20',
  'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
  'bg-blue-500/10 text-blue-400 border-blue-500/20',
]

function getTagColor(tag: string): string {
  let hash = 0
  for (let i = 0; i < tag.length; i++) {
    hash = tag.charCodeAt(i) + ((hash << 5) - hash)
  }
  return tagColors[Math.abs(hash) % tagColors.length]
}

export function NoteCard({
  title,
  content,
  tags,
  mood,
  created_at,
  pinned,
  className,
}: NoteCardProps) {
  return (
    <div
      className={clsx(
        'bg-zinc-900 border rounded-xl p-4 transition-all duration-200',
        'hover:-translate-y-0.5 hover:shadow-lg',
        pinned
          ? 'border-amber-500/30 bg-amber-500/[0.02]'
          : 'border-zinc-800 hover:border-zinc-700',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2 mb-2">
        <h3 className="text-sm font-semibold text-zinc-100 truncate flex-1">
          {title}
        </h3>
        <div className="flex items-center gap-1.5 shrink-0">
          {mood && (
            <span className="text-base leading-none" title="Mood">
              {mood}
            </span>
          )}
          {pinned && (
            <Pin size={13} className="text-amber-400 fill-amber-400" />
          )}
        </div>
      </div>

      <p className="text-xs text-zinc-400 leading-relaxed line-clamp-3 mb-3">
        {content}
      </p>

      <div className="flex items-center justify-between gap-2">
        {tags && tags.length > 0 ? (
          <div className="flex flex-wrap gap-1 flex-1 min-w-0">
            {tags.slice(0, 3).map((tag) => (
              <span
                key={tag}
                className={clsx(
                  'inline-flex items-center px-1.5 py-0.5 text-[10px] font-medium rounded-full border',
                  getTagColor(tag),
                )}
              >
                {tag}
              </span>
            ))}
            {tags.length > 3 && (
              <span className="text-[10px] text-zinc-500 self-center">
                +{tags.length - 3}
              </span>
            )}
          </div>
        ) : (
          <div />
        )}

        <div className="flex items-center gap-1 text-zinc-500 shrink-0">
          <Clock size={11} />
          <span className="text-[10px]">{formatRelativeTime(created_at)}</span>
        </div>
      </div>
    </div>
  )
}
