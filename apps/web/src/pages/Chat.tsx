import { useEffect, useRef } from 'react'
import { RotateCcw, Bot } from 'lucide-react'
import { useChat } from '@/lib/use-chat'
import { MessageBubble } from '@/components/chat/MessageBubble'
import { ChatInput } from '@/components/chat/ChatInput'

function EmptyState() {
  return (
    <div className="flex-1 flex items-center justify-center">
      <div className="text-center max-w-sm">
        <div className="mx-auto mb-6 h-16 w-16 rounded-2xl bg-gradient-to-br from-daemon-500/20 to-daemon-700/20 border border-daemon-500/10 flex items-center justify-center">
          <Bot className="h-8 w-8 text-daemon-400" />
        </div>
        <h2 className="text-xl font-semibold text-zinc-200 mb-2">Talk to Daemon</h2>
        <p className="text-sm text-zinc-500 leading-relaxed">
          Your personal AI with memory and skills. Ask about your fitness, log workouts, or just
          have a conversation. Everything is remembered.
        </p>
        <div className="flex flex-wrap justify-center gap-2 mt-6">
          {['Log a workout', 'Show my fitness plan', 'What do you know about me?'].map(
            (suggestion) => (
              <span
                key={suggestion}
                className="text-xs text-zinc-400 bg-zinc-800/60 border border-zinc-700/40 rounded-full px-3 py-1.5 cursor-default"
              >
                {suggestion}
              </span>
            )
          )}
        </div>
      </div>
    </div>
  )
}

export default function ChatPage() {
  const { messages, sendMessage, isStreaming, clearMessages, retryLast } = useChat()
  const scrollRef = useRef<HTMLDivElement>(null)
  const scrollContainerRef = useRef<HTMLDivElement>(null)

  // Auto-scroll to bottom on new messages or streaming updates
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollIntoView({ behavior: 'smooth' })
    }
  }, [messages])

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <header className="flex items-center justify-between border-b border-zinc-800/60 bg-zinc-950/50 backdrop-blur-sm px-6 py-3 shrink-0">
        <div>
          <h1 className="text-sm font-semibold text-zinc-200">Chat</h1>
          <p className="text-xs text-zinc-500">Streaming conversation with Daemon</p>
        </div>
        {messages.length > 0 && (
          <button
            onClick={clearMessages}
            disabled={isStreaming}
            className="flex items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-300 disabled:opacity-40 transition-colors rounded-lg px-2 py-1.5 hover:bg-zinc-800/60"
          >
            <RotateCcw className="h-3 w-3" />
            New chat
          </button>
        )}
      </header>

      {/* Messages area */}
      {messages.length === 0 ? (
        <EmptyState />
      ) : (
        <div ref={scrollContainerRef} className="flex-1 overflow-y-auto">
          <div className="max-w-3xl mx-auto py-4">
            {messages.map((msg, i) => (
              <MessageBubble
                key={msg.id}
                message={msg}
                onRetry={retryLast}
                isLast={i === messages.length - 1}
                isStreaming={isStreaming}
              />
            ))}
            <div ref={scrollRef} />
          </div>
        </div>
      )}

      {/* Input */}
      <ChatInput onSend={sendMessage} disabled={isStreaming} />
    </div>
  )
}
