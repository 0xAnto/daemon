import { useEffect, useRef, useState } from 'react'
import { RotateCcw, Bot, SendHorizonal, Dumbbell, Bell, Sparkles, NotebookPen, Brain, BookOpen, TrendingUp } from 'lucide-react'
import clsx from 'clsx'
import { useChat } from '@/lib/use-chat'
import { MessageBubble } from '@/components/chat/MessageBubble'
import type { ChatMessage } from '@/types'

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
  chat?: ReturnType<typeof useChat>
}

export function ChatMain({ className, userName, onActivity, chat: externalChat }: ChatMainProps) {
  const internalChat = useChat()
  const { messages, sendMessage, isStreaming, isLoadingHistory, clearMessages } = externalChat ?? internalChat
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
          {isStreaming && (
            <span className="text-[10px] text-daemon-400 animate-pulse">thinking...</span>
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
          <div className="text-center max-w-lg">
            <h2 className="text-xl font-semibold text-zinc-100 mb-2">
              {getGreeting()}, {firstName}
            </h2>
            <p className="text-sm text-zinc-500 leading-relaxed mb-8">
              I remember everything about your life so you can focus on living it. Just talk to me — I'll handle the rest.
            </p>

            <div className="flex flex-wrap justify-center gap-2">
              {([
                { icon: Dumbbell, label: 'I just ran for 30 minutes', color: 'text-orange-400' },
                { icon: TrendingUp, label: 'Show my workout progress', color: 'text-emerald-400' },
                { icon: Sparkles, label: 'Start a daily meditation habit', color: 'text-amber-400' },
                { icon: NotebookPen, label: 'Save a note about project ideas', color: 'text-cyan-400' },
                { icon: BookOpen, label: 'Help me learn guitar', color: 'text-rose-400' },
                { icon: Brain, label: 'What do you know about me?', color: 'text-daemon-400' },
              ] as const).map(({ icon: Icon, label, color }) => (
                <button
                  key={label}
                  onClick={() => {
                    setValue(label)
                    textareaRef.current?.focus()
                  }}
                  className="inline-flex items-center gap-2 rounded-full border border-zinc-800/60 bg-zinc-900/50 px-4 py-2 text-xs text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/60 hover:border-zinc-700/60 transition-all duration-200"
                >
                  <Icon className={clsx('h-3.5 w-3.5 shrink-0', color)} />
                  <span>{label}</span>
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
