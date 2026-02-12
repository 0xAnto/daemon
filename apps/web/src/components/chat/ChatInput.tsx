import { useState, useRef, useEffect } from 'react'
import { SendHorizonal } from 'lucide-react'
import clsx from 'clsx'

interface ChatInputProps {
  onSend: (message: string) => void
  disabled?: boolean
}

export function ChatInput({ onSend, disabled = false }: ChatInputProps) {
  const [value, setValue] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  // Auto-resize textarea
  useEffect(() => {
    const textarea = textareaRef.current
    if (!textarea) return
    textarea.style.height = 'auto'
    textarea.style.height = `${Math.min(textarea.scrollHeight, 160)}px`
  }, [value])

  // Focus on mount
  useEffect(() => {
    textareaRef.current?.focus()
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (disabled || document.activeElement?.tagName === 'TEXTAREA') return
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        textareaRef.current?.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [disabled])

  const handleSubmit = () => {
    if (!value.trim() || disabled) return
    onSend(value)
    setValue('')
    // Reset textarea height
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSubmit()
    }
  }

  return (
    <div className="border-t border-zinc-800 bg-zinc-950/80 backdrop-blur-sm px-4 py-3">
      <div className="max-w-3xl mx-auto">
        <div
          className={clsx(
            'flex items-end gap-2 rounded-xl border bg-zinc-900 px-3 py-2 transition-colors',
            disabled ? 'border-zinc-800 opacity-70' : 'border-zinc-700 focus-within:border-daemon-600/50'
          )}
        >
          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={disabled ? 'Daemon is thinking...' : 'Message Daemon...'}
            disabled={disabled}
            rows={1}
            className={clsx(
              'flex-1 resize-none bg-transparent text-sm text-zinc-100 placeholder-zinc-500',
              'focus:outline-none disabled:cursor-not-allowed',
              'min-h-[24px] max-h-[160px] py-0.5'
            )}
          />
          <button
            onClick={handleSubmit}
            disabled={disabled || !value.trim()}
            className={clsx(
              'shrink-0 rounded-lg p-1.5 transition-all duration-200',
              value.trim() && !disabled
                ? 'bg-daemon-600 text-white hover:bg-daemon-500 shadow-md shadow-daemon-900/30'
                : 'text-zinc-600 cursor-not-allowed'
            )}
          >
            <SendHorizonal className="h-4 w-4" />
          </button>
        </div>
        <p className="text-[10px] text-zinc-600 mt-1.5 text-center">
          Daemon can make mistakes. Press Shift+Enter for a new line.
        </p>
      </div>
    </div>
  )
}
