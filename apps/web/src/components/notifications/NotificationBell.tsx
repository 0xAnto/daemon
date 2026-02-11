import { useState, useEffect, useCallback } from 'react'
import { Bell } from 'lucide-react'
import { api } from '@/lib/api'
import { NotificationDropdown } from './NotificationDropdown'

const POLL_INTERVAL = 30_000 // 30 seconds

export function NotificationBell() {
  const [unreadCount, setUnreadCount] = useState(0)
  const [open, setOpen] = useState(false)

  const fetchCount = useCallback(() => {
    api.getUnreadNotificationCount().then(setUnreadCount).catch(() => {})
  }, [])

  useEffect(() => {
    fetchCount()
    const interval = setInterval(fetchCount, POLL_INTERVAL)
    return () => clearInterval(interval)
  }, [fetchCount])

  const handleToggle = () => setOpen((prev) => !prev)
  const handleClose = () => {
    setOpen(false)
    // Refresh count after viewing
    fetchCount()
  }

  return (
    <div className="relative">
      <button
        onClick={handleToggle}
        className="flex items-center justify-center h-7 w-7 rounded-lg text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800/60 transition-colors relative"
        title="Notifications"
      >
        <Bell className="h-3.5 w-3.5" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 h-4 min-w-[16px] px-1 rounded-full bg-daemon-500 text-white text-[9px] font-bold flex items-center justify-center leading-none">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>
      {open && <NotificationDropdown onClose={handleClose} />}
    </div>
  )
}
