import { useEffect, useRef, useState } from 'react'
import { RotateCcw, Bot, SendHorizonal, Sparkles } from 'lucide-react'
import clsx from 'clsx'
import { useChat } from '@/lib/use-chat'
import { MessageBubble } from '@/components/chat/MessageBubble'

function getGreeting(): string {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

interface ChatMainProps {
  className?: string
  userName?: string
  onActivity?: () => void
}

export function ChatMain({ className, userName, onActivity }: ChatMainProps) {
  const { messages, sendMessage, isStreaming, isLoadingHistory, clearMessages } = useChat()
  const [value, setValue] = useState('')
  const scrollRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const scrollContainerRef = useRef<HTMLDivElement>(null)

  // Auto-scroll on new messages
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollIntoView({ behavior: 'smooth' })
    }
  }, [messages])

  // Auto-resize textarea
  useEffect(() => {
    const ta = textareaRef.current
    if (!ta) return
    ta.style.height = 'auto'
    ta.style.height = `${Math.min(ta.scrollHeight, 160)}px`
  }, [value])

  // Focus on mount
  useEffect(() => {
    textareaRef.current?.focus()
  }, [])

  // Notify parent when a tool call completes (so ContextPanel can refresh)
  const prevMsgCount = useRef(messages.length)
  useEffect(() => {
    if (messages.length > prevMsgCount.current) {
      onActivity?.()
    }
    prevMsgCount.current = messages.length
  }, [messages.length, onActivity])

  const handleSubmit = () => {
    if (!value.trim() || isStreaming) return
    sendMessage(value.trim())
    setValue('')
    if (textareaRef.current) textareaRef.current.style.height = 'auto'
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSubmit()
    }
  }

  const firstName = userName?.split(' ')[0] ?? 'there'

  return (
    <div className={clsx('flex flex-col h-full', className)}>
      {/* Chat header */}
      <div className="flex items-center justify-between px-5 py-2.5 border-b border-zinc-800/60 shrink-0">
        <div className="flex items-center gap-2">
          <div className="h-6 w-6 rounded-md bg-gradient-to-br from-daemon-500 to-daemon-700 flex items-center justify-center">
            <Sparkles className="h-3 w-3 text-white" />
          </div>
          <span className="text-sm font-medium text-zinc-300">Daemon</span>
          {isStreaming && (
            <span className="text-[10px] text-daemon-400 animate-pulse ml-1">thinking...</span>
          )}
        </div>
        {messages.length > 0 && (
          <button
            onClick={clearMessages}
            disabled={isStreaming}
            className="flex items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-300 disabled:opacity-40 transition-colors rounded-lg px-2 py-1 hover:bg-zinc-800/60"
          >
            <RotateCcw className="h-3 w-3" />
            New chat
          </button>
        )}
      </div>

      {/* Messages area */}
      {isLoadingHistory ? (
        <div className="flex-1 flex items-center justify-center">
          <div className="text-sm text-zinc-500 animate-pulse">Loading conversation...</div>
        </div>
      ) : messages.length === 0 ? (
        <div className="flex-1 flex items-center justify-center px-6">
          <div className="text-center max-w-md">
            <div className="mx-auto mb-5 h-14 w-14 rounded-2xl bg-gradient-to-br from-daemon-500/20 to-daemon-700/20 border border-daemon-500/10 flex items-center justify-center">
              <Bot className="h-7 w-7 text-daemon-400" />
            </div>
            <h2 className="text-lg font-semibold text-zinc-200 mb-1.5">
              {getGreeting()}, {firstName}
            </h2>
            <p className="text-sm text-zinc-500 leading-relaxed mb-5">
              I'm Daemon, your personal AI. Tell me about your goals, log workouts, or ask me anything.
              I'll remember everything.
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {[
                'I want to lose 5kg in 2 months',
                'Log a 30 min run',
                'What do you know about me?',
              ].map((suggestion) => (
                <button
                  key={suggestion}
                  onClick={() => {
                    setValue(suggestion)
                    textareaRef.current?.focus()
                  }}
                  className="text-xs text-zinc-400 bg-zinc-800/60 border border-zinc-700/40 rounded-full px-3 py-1.5 hover:border-daemon-600/40 hover:text-zinc-300 transition-colors"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div ref={scrollContainerRef} className="flex-1 overflow-y-auto">
          <div className="max-w-3xl mx-auto py-4">
            {messages.map((msg) => (
              <MessageBubble key={msg.id} message={msg} />
            ))}
            <div ref={scrollRef} />
          </div>
        </div>
      )}

      {/* Input bar — pinned at bottom */}
      <div className="border-t border-zinc-800/60 bg-zinc-950/80 backdrop-blur-sm px-4 py-3 shrink-0">
        <div className="max-w-3xl mx-auto">
          <div
            className={clsx(
              'flex items-end gap-2 rounded-xl border bg-zinc-900 px-3 py-2 transition-colors',
              isStreaming
                ? 'border-zinc-800 opacity-70'
                : 'border-zinc-700 focus-within:border-daemon-600/50'
            )}
          >
            <textarea
              ref={textareaRef}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={isStreaming ? 'Daemon is thinking...' : 'Message Daemon...'}
              disabled={isStreaming}
              rows={1}
              className="flex-1 resize-none bg-transparent text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none disabled:cursor-not-allowed min-h-[24px] max-h-[160px] py-0.5"
            />
            <button
              onClick={handleSubmit}
              disabled={isStreaming || !value.trim()}
              className={clsx(
                'shrink-0 rounded-lg p-1.5 transition-all duration-200',
                value.trim() && !isStreaming
                  ? 'bg-daemon-600 text-white hover:bg-daemon-500 shadow-md shadow-daemon-900/30'
                  : 'text-zinc-600 cursor-not-allowed'
              )}
            >
              <SendHorizonal className="h-4 w-4" />
            </button>
          </div>
          <p className="text-[10px] text-zinc-600 mt-1.5 text-center">
            Press Shift+Enter for a new line
          </p>
        </div>
      </div>
    </div>
  )
}
