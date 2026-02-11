import { useState } from 'react'
import clsx from 'clsx'
import { Card } from '../ui/Card'
import { EmptyState } from '../ui/EmptyState'
import { CheckCircle2, Circle, ClipboardList } from 'lucide-react'

interface ChecklistItem {
  id: string
  label: string
  completed?: boolean
  description?: string
}

interface ChecklistProps {
  title: string
  items: ChecklistItem[]
  onToggle?: (id: string) => void
  className?: string
}

export function Checklist({
  title,
  items,
  onToggle,
  className,
}: ChecklistProps) {
  const [localItems, setLocalItems] = useState<Record<string, boolean>>({})

  const handleToggle = (id: string) => {
    if (onToggle) {
      onToggle(id)
    } else {
      setLocalItems((prev) => ({ ...prev, [id]: !prev[id] }))
    }
  }

  const getCompleted = (item: ChecklistItem) =>
    localItems[item.id] !== undefined ? localItems[item.id] : (item.completed ?? false)

  const completedCount = items.filter(getCompleted).length
  const total = items.length

  return (
    <Card className={clsx('flex flex-col', className)}>
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-medium text-zinc-300">{title}</h3>
        {total > 0 && (
          <span className="text-xs text-zinc-500 tabular-nums">
            {completedCount}/{total}
          </span>
        )}
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={<ClipboardList size={28} />}
          title="No items"
          description="Your checklist is empty."
        />
      ) : (
        <div className="flex flex-col gap-1">
          {items.map((item) => {
            const completed = getCompleted(item)
            return (
              <button
                key={item.id}
                onClick={() => handleToggle(item.id)}
                className={clsx(
                  'flex items-start gap-3 rounded-lg px-3 py-2.5 text-left',
                  'transition-colors duration-150',
                  'hover:bg-zinc-800/50',
                )}
              >
                {completed ? (
                  <CheckCircle2
                    size={18}
                    className="text-emerald-400 shrink-0 mt-0.5"
                  />
                ) : (
                  <Circle
                    size={18}
                    className="text-zinc-600 shrink-0 mt-0.5"
                  />
                )}
                <div className="flex flex-col gap-0.5 min-w-0">
                  <span
                    className={clsx(
                      'text-sm transition-colors duration-150',
                      completed
                        ? 'text-zinc-500 line-through'
                        : 'text-zinc-200',
                    )}
                  >
                    {item.label}
                  </span>
                  {item.description && (
                    <span className="text-xs text-zinc-500 truncate">
                      {item.description}
                    </span>
                  )}
                </div>
              </button>
            )
          })}
        </div>
      )}
    </Card>
  )
}
