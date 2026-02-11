import { useState, useEffect, useRef } from 'react'
import { Bell } from 'lucide-react'
import clsx from 'clsx'
import { api } from '@/lib/api'

interface Notification {
  id: string
  reminderId: string | null
  title: string
  body: string | null
  read: boolean
  createdAt: string
}

interface NotificationDropdownProps {
  onClose: () => void
}

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime()
  const mins = Math.floor(diff / 60_000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  return `${days}d ago`
}

export function NotificationDropdown({ onClose }: NotificationDropdownProps) {
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [loading, setLoading] = useState(true)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    api.getNotifications().then((n) => {
      setNotifications(n)
      setLoading(false)
    }).catch(() => setLoading(false))
  }, [])

  // Close on backdrop click
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onClose()
      }
    }
    // Delay to avoid closing immediately on the same click that opened it
    const timer = setTimeout(() => {
      document.addEventListener('mousedown', handleClick)
    }, 0)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('mousedown', handleClick)
    }
  }, [onClose])

  const handleMarkRead = async (id: string) => {
    await api.markNotificationRead(id).catch(() => {})
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n)),
    )
  }

  return (
    <div
      ref={ref}
      className="absolute right-0 top-full mt-2 w-80 max-h-80 overflow-y-auto rounded-xl border border-zinc-800/60 bg-zinc-900 shadow-xl shadow-black/40 z-50"
    >
      <div className="px-3 py-2.5 border-b border-zinc-800/60">
        <h3 className="text-xs font-semibold text-zinc-300">Notifications</h3>
      </div>

      {loading ? (
        <div className="px-3 py-6 text-center text-xs text-zinc-600">Loading...</div>
      ) : notifications.length === 0 ? (
        <div className="px-3 py-6 text-center">
          <Bell className="h-5 w-5 text-zinc-700 mx-auto mb-1.5" />
          <p className="text-xs text-zinc-600">No notifications yet</p>
        </div>
      ) : (
        <div>
          {notifications.map((n) => (
            <button
              key={n.id}
              onClick={() => !n.read && handleMarkRead(n.id)}
              className={clsx(
                'w-full text-left px-3 py-2.5 border-b border-zinc-800/30 hover:bg-zinc-800/40 transition-colors',
                !n.read && 'bg-daemon-900/10',
              )}
            >
              <div className="flex items-start gap-2">
                {!n.read && (
                  <div className="h-2 w-2 rounded-full bg-daemon-400 mt-1.5 shrink-0" />
                )}
                <div className={clsx('min-w-0 flex-1', n.read && 'ml-4')}>
                  <p className={clsx(
                    'text-xs truncate',
                    n.read ? 'text-zinc-500' : 'text-zinc-200 font-medium',
                  )}>
                    {n.title}
                  </p>
                  {n.body && (
                    <p className="text-[11px] text-zinc-600 line-clamp-2 mt-0.5">{n.body}</p>
                  )}
                  <p className="text-[10px] text-zinc-700 mt-1">{timeAgo(n.createdAt)}</p>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
