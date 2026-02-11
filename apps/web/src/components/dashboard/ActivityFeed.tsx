import clsx from 'clsx'
import { Card } from '../ui/Card'
import { EmptyState } from '../ui/EmptyState'
import {
  Activity,
  Dumbbell,
  Clock,
  MessageSquare,
  CheckCircle2,
  Star,
  Zap,
  Heart,
  type LucideIcon,
} from 'lucide-react'

interface FeedItem {
  id: string
  icon?: string
  label: string
  description?: string
  timestamp: string
  type?: string
}

interface ActivityFeedProps {
  title?: string
  items: FeedItem[]
  max_items?: number
  className?: string
}

const feedIconMap: Record<string, LucideIcon> = {
  activity: Activity,
  workout: Dumbbell,
  dumbbell: Dumbbell,
  clock: Clock,
  message: MessageSquare,
  check: CheckCircle2,
  star: Star,
  zap: Zap,
  heart: Heart,
}

const typeColorMap: Record<string, string> = {
  workout: 'text-emerald-400 bg-emerald-500/10',
  message: 'text-daemon-400 bg-daemon-500/10',
  achievement: 'text-amber-400 bg-amber-500/10',
  reminder: 'text-blue-400 bg-blue-500/10',
  default: 'text-zinc-400 bg-zinc-800',
}

function formatTimestamp(timestamp: string): string {
  try {
    const date = new Date(timestamp)
    const now = new Date()
    const diffMs = now.getTime() - date.getTime()
    const diffMins = Math.floor(diffMs / 60000)
    const diffHours = Math.floor(diffMs / 3600000)
    const diffDays = Math.floor(diffMs / 86400000)

    if (diffMins < 1) return 'just now'
    if (diffMins < 60) return `${diffMins}m ago`
    if (diffHours < 24) return `${diffHours}h ago`
    if (diffDays < 7) return `${diffDays}d ago`

    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  } catch {
    return timestamp
  }
}

export function ActivityFeed({
  title,
  items,
  max_items,
  className,
}: ActivityFeedProps) {
  const displayItems = max_items ? items.slice(0, max_items) : items

  return (
    <Card className={clsx('flex flex-col', className)}>
      {title && (
        <h3 className="text-sm font-medium text-zinc-300 mb-4">{title}</h3>
      )}

      {items.length === 0 ? (
        <EmptyState
          icon={<Activity size={28} />}
          title="No activity"
          description="Your recent activity will appear here."
        />
      ) : (
        <div className="flex flex-col">
          {displayItems.map((item, i) => {
            const IconComponent = item.icon
              ? feedIconMap[item.icon]
              : item.type
                ? feedIconMap[item.type]
                : Activity
            const colorClass = typeColorMap[item.type || 'default'] || typeColorMap.default

            return (
              <div
                key={item.id}
                className={clsx(
                  'flex items-start gap-3 py-3',
                  i !== displayItems.length - 1 && 'border-b border-zinc-800/50',
                )}
              >
                <div
                  className={clsx(
                    'shrink-0 rounded-lg p-2 mt-0.5',
                    colorClass,
                  )}
                >
                  {IconComponent ? <IconComponent size={14} /> : <Activity size={14} />}
                </div>

                <div className="flex-1 min-w-0">
                  <p className="text-sm text-zinc-200">{item.label}</p>
                  {item.description && (
                    <p className="text-xs text-zinc-500 mt-0.5 truncate">
                      {item.description}
                    </p>
                  )}
                </div>

                <span className="text-xs text-zinc-600 shrink-0 mt-0.5">
                  {formatTimestamp(item.timestamp)}
                </span>
              </div>
            )
          })}
        </div>
      )}
    </Card>
  )
}
