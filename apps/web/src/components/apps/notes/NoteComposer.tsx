import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import clsx from 'clsx'
import { api } from '@/lib/api'

interface NoteComposerProps {
  className?: string
}

export function NoteComposer({ className }: NoteComposerProps) {
  const [expanded, setExpanded] = useState(false)
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [tagInput, setTagInput] = useState('')
  const [tags, setTags] = useState<string[]>([])
  const [saving, setSaving] = useState(false)

  const addTag = () => {
    const tag = tagInput.trim().toLowerCase()
    if (tag && !tags.includes(tag)) {
      setTags([...tags, tag])
    }
    setTagInput('')
  }

  const removeTag = (tag: string) => {
    setTags(tags.filter((t) => t !== tag))
  }

  const handleSave = async () => {
    if (!title.trim()) return
    setSaving(true)
    try {
      await api.createNote({ title: title.trim(), content: content.trim(), tags })
      setTitle('')
      setContent('')
      setTags([])
      setExpanded(false)
      window.dispatchEvent(new CustomEvent('notes-updated'))
    } catch (err) {
      console.error('Failed to save note:', err)
    } finally {
      setSaving(false)
    }
  }

  if (!expanded) {
    return (
      <button
        onClick={() => setExpanded(true)}
        className={clsx(
          'w-full flex items-center gap-2 px-4 py-3 rounded-xl border border-dashed border-zinc-700/60 text-sm text-zinc-500 hover:text-zinc-300 hover:border-zinc-600 transition-colors',
          className
        )}
      >
        <Plus className="h-4 w-4" />
        New note...
      </button>
    )
  }

  return (
    <div className={clsx('rounded-xl border border-zinc-800/60 bg-zinc-900/50 p-4 space-y-3', className)}>
      <input
        type="text"
        placeholder="Note title..."
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        className="w-full bg-transparent text-sm text-zinc-200 placeholder-zinc-600 outline-none font-medium"
        autoFocus
      />

      <textarea
        placeholder="Write your note..."
        value={content}
        onChange={(e) => setContent(e.target.value)}
        rows={4}
        className="w-full bg-transparent text-sm text-zinc-300 placeholder-zinc-600 outline-none resize-none"
      />

      {/* Tags */}
      <div className="flex flex-wrap items-center gap-1.5">
        {tags.map((tag) => (
          <span
            key={tag}
            className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] bg-amber-500/10 text-amber-400 border border-amber-500/20"
          >
            {tag}
            <button onClick={() => removeTag(tag)} className="hover:text-amber-200">
              <X className="h-2.5 w-2.5" />
            </button>
          </span>
        ))}
        <input
          type="text"
          placeholder="Add tag..."
          value={tagInput}
          onChange={(e) => setTagInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault()
              addTag()
            }
          }}
          className="bg-transparent text-[10px] text-zinc-400 placeholder-zinc-600 outline-none w-16"
        />
      </div>

      {/* Actions */}
      <div className="flex items-center justify-end gap-2 pt-1">
        <button
          onClick={() => {
            setExpanded(false)
            setTitle('')
            setContent('')
            setTags([])
          }}
          className="px-3 py-1.5 text-xs text-zinc-500 hover:text-zinc-300 transition-colors"
        >
          Cancel
        </button>
        <button
          onClick={handleSave}
          disabled={!title.trim() || saving}
          className="px-3 py-1.5 text-xs font-medium rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20 hover:bg-amber-500/20 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          {saving ? 'Saving...' : 'Save'}
        </button>
      </div>
    </div>
  )
}
