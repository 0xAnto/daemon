import { useState, useEffect, useRef } from 'react'
import { Sparkles, X, SendHorizonal } from 'lucide-react'
import clsx from 'clsx'
import { useChat } from '@/lib/use-chat'

export function AmbientChat() {
  const [open, setOpen] = useState(false)
  const { messages, sendMessage, isStreaming, clearMessages } = useChat()
  const [value, setValue] = useState('')
  const scrollRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  // Auto-scroll on new messages
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollIntoView({ behavior: 'smooth' })
    }
  }, [messages])

  // Focus input when opened
  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 100)
    }
  }, [open])

  const handleSubmit = () => {
    if (!value.trim() || isStreaming) return
    sendMessage(value.trim())
    setValue('')
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSubmit()
    }
  }

  // Collapsed pill
  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="fixed bottom-6 right-6 flex items-center gap-2 rounded-full bg-daemon-600 px-4 py-2.5 text-sm font-medium text-white shadow-lg shadow-daemon-900/40 hover:bg-daemon-500 transition-all duration-200 hover:shadow-xl z-50"
      >
        <Sparkles className="h-4 w-4" />
        Ask Daemon
      </button>
    )
  }

  // Expanded panel
  return (
    <div className="fixed bottom-6 right-6 w-[400px] h-[520px] flex flex-col rounded-xl border border-zinc-800 bg-zinc-900/95 backdrop-blur-md shadow-2xl z-50 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-800/60 shrink-0">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-daemon-400" />
          <span className="text-sm font-medium text-zinc-200">Daemon</span>
          {isStreaming && (
            <span className="text-[10px] text-daemon-400 animate-pulse">thinking...</span>
          )}
        </div>
        <div className="flex items-center gap-1">
          {messages.length > 0 && (
            <button
              onClick={clearMessages}
              disabled={isStreaming}
              className="text-[10px] text-zinc-500 hover:text-zinc-300 px-2 py-1 rounded transition-colors"
            >
              Clear
            </button>
          )}
          <button
            onClick={() => setOpen(false)}
            className="text-zinc-500 hover:text-zinc-300 p-1 rounded transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
        {messages.length === 0 && (
          <div className="flex items-center justify-center h-full">
            <p className="text-xs text-zinc-600 text-center">
              Ask me anything — fitness, schedule, notes, or just chat.
            </p>
          </div>
        )}
        {messages.map((msg) => (
          <div key={msg.id} className={clsx('flex', msg.role === 'user' ? 'justify-end' : 'justify-start')}>
            <div
              className={clsx(
                'max-w-[85%] rounded-xl px-3 py-2 text-sm leading-relaxed',
                msg.role === 'user'
                  ? 'bg-daemon-600 text-white rounded-br-md'
                  : 'bg-zinc-800/80 text-zinc-100 rounded-bl-md border border-zinc-700/30'
              )}
            >
              {msg.content ? (
                <div className="whitespace-pre-wrap break-words">{msg.content}</div>
              ) : msg.isStreaming ? (
                <span className="inline-flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-daemon-400 animate-[pulse_1.2s_ease-in-out_infinite]" />
                  <span className="h-1.5 w-1.5 rounded-full bg-daemon-400 animate-[pulse_1.2s_ease-in-out_0.2s_infinite]" />
                  <span className="h-1.5 w-1.5 rounded-full bg-daemon-400 animate-[pulse_1.2s_ease-in-out_0.4s_infinite]" />
                </span>
              ) : null}
            </div>
          </div>
        ))}
        <div ref={scrollRef} />
      </div>

      {/* Input */}
      <div className="border-t border-zinc-800/60 px-3 py-2.5 shrink-0">
        <div
          className={clsx(
            'flex items-end gap-2 rounded-lg border bg-zinc-800/60 px-2.5 py-1.5 transition-colors',
            isStreaming ? 'border-zinc-700 opacity-70' : 'border-zinc-700 focus-within:border-daemon-600/50'
          )}
        >
          <textarea
            ref={inputRef}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={isStreaming ? 'Thinking...' : 'Message...'}
            disabled={isStreaming}
            rows={1}
            className="flex-1 resize-none bg-transparent text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none disabled:cursor-not-allowed min-h-[22px] max-h-[80px] py-0.5"
          />
          <button
            onClick={handleSubmit}
            disabled={isStreaming || !value.trim()}
            className={clsx(
              'shrink-0 rounded-md p-1 transition-all',
              value.trim() && !isStreaming
                ? 'bg-daemon-600 text-white hover:bg-daemon-500'
                : 'text-zinc-600 cursor-not-allowed'
            )}
          >
            <SendHorizonal className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  )
}
