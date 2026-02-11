import { useState, useMemo } from 'react'
import clsx from 'clsx'
import { Search, StickyNote } from 'lucide-react'
import { NoteCard } from './NoteCard'

interface NoteItem {
  id: string
  title: string
  content: string
  tags?: string[]
  mood?: string
  created_at: string
  pinned?: boolean
}

interface NoteListProps {
  title?: string
  notes: NoteItem[]
  max_items?: number
  show_search?: boolean
  className?: string
}

export function NoteList({
  title = 'Notes',
  notes,
  max_items,
  show_search = false,
  className,
}: NoteListProps) {
  const [search, setSearch] = useState('')

  const filtered = useMemo(() => {
    let result = notes

    if (search.trim()) {
      const q = search.toLowerCase()
      result = result.filter(
        (n) =>
          n.title.toLowerCase().includes(q) ||
          n.content.toLowerCase().includes(q) ||
          n.tags?.some((t) => t.toLowerCase().includes(q)),
      )
    }

    // Pinned notes first, then by date
    result = [...result].sort((a, b) => {
      if (a.pinned && !b.pinned) return -1
      if (!a.pinned && b.pinned) return 1
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    })

    if (max_items) {
      result = result.slice(0, max_items)
    }

    return result
  }, [notes, search, max_items])

  const isEmpty = !notes || notes.length === 0

  return (
    <div
      className={clsx(
        'bg-zinc-900 border border-zinc-800 rounded-xl p-5',
        className,
      )}
    >
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-medium text-zinc-300">{title}</h3>
        <span className="text-xs text-zinc-500 tabular-nums">
          {notes.length} note{notes.length !== 1 ? 's' : ''}
        </span>
      </div>

      {show_search && !isEmpty && (
        <div className="relative mb-4">
          <Search
            size={14}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search notes..."
            className={clsx(
              'w-full bg-zinc-800/60 border border-zinc-700/50 rounded-lg',
              'pl-9 pr-3 py-2 text-xs text-zinc-200',
              'placeholder:text-zinc-500 focus:outline-none',
              'focus:border-amber-500/40 focus:ring-1 focus:ring-amber-500/20',
              'transition-colors',
            )}
          />
        </div>
      )}

      {isEmpty ? (
        <div className="flex flex-col items-center justify-center py-10 text-center">
          <StickyNote size={28} className="text-zinc-600 mb-3" />
          <p className="text-sm text-zinc-400">No notes yet</p>
          <p className="text-xs text-zinc-500 mt-1">
            Your notes and journal entries will appear here.
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-10 text-center">
          <Search size={28} className="text-zinc-600 mb-3" />
          <p className="text-sm text-zinc-400">No matching notes</p>
          <p className="text-xs text-zinc-500 mt-1">
            Try a different search term.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {filtered.map((note) => (
            <NoteCard
              key={note.id}
              title={note.title}
              content={note.content}
              tags={note.tags}
              mood={note.mood}
              created_at={note.created_at}
              pinned={note.pinned}
            />
          ))}
        </div>
      )}
    </div>
  )
}
