import { useState } from 'react'
import clsx from 'clsx'
import { Bot, User, Zap, Copy, Check, RotateCcw } from 'lucide-react'
import type { ChatMessage } from '@/types'
import { ToolCallCard } from './ToolCallCard'

interface MessageBubbleProps {
  message: ChatMessage
  onRetry?: () => void
  isLast?: boolean
  isStreaming?: boolean
}

function TypingIndicator() {
  return (
    <span className="inline-flex items-center gap-1 ml-1">
      <span className="h-1.5 w-1.5 rounded-full bg-zinc-400 animate-[pulse_1.2s_ease-in-out_infinite]" />
      <span className="h-1.5 w-1.5 rounded-full bg-zinc-400 animate-[pulse_1.2s_ease-in-out_0.2s_infinite]" />
      <span className="h-1.5 w-1.5 rounded-full bg-zinc-400 animate-[pulse_1.2s_ease-in-out_0.4s_infinite]" />
    </span>
  )
}

function formatTime(date: Date): string {
  return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
}

export function MessageBubble({ message, onRetry, isLast, isStreaming: parentStreaming }: MessageBubbleProps) {
  const isUser = message.role === 'user'
  const isAssistant = message.role === 'assistant'
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    if (!message.content) return
    await navigator.clipboard.writeText(message.content)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const showRetry = isAssistant && isLast && !parentStreaming && !message.isStreaming && !message.content.trim()

  return (
    <div
      className={clsx('flex gap-3 px-4 py-3 group', isUser ? 'justify-end' : 'justify-start')}
    >
      {/* Assistant avatar */}
      {isAssistant && (
        <div className="shrink-0 mt-1">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.05]">
            <Bot className="h-3.5 w-3.5 text-zinc-300" />
          </div>
        </div>
      )}

      <div className={clsx('flex flex-col max-w-[680px]', isUser ? 'items-end' : 'items-start')}>
        {/* Message bubble */}
        <div
          className={clsx(
            'rounded-2xl px-3.5 py-2 text-sm leading-relaxed',
            isUser
              ? 'rounded-br-md bg-white/[0.1] text-zinc-50'
              : 'rounded-bl-md border border-white/[0.06] bg-white/[0.025] text-zinc-200'
          )}
        >
          {/* Render content with basic line break support */}
          {message.content ? (
            <div className="whitespace-pre-wrap break-words">{message.content}</div>
          ) : message.isStreaming ? (
            <TypingIndicator />
          ) : null}
        </div>

        {/* Tool calls */}
        {message.toolCalls && message.toolCalls.length > 0 && (
          <div className="w-full mt-1">
            {message.toolCalls.map((tc) => (
              <ToolCallCard key={tc.id} toolCall={tc} />
            ))}
          </div>
        )}

        {/* Streaming indicator (when content exists but still streaming) */}
        {isAssistant && message.isStreaming && message.content && (
          <div className="flex items-center gap-1.5 mt-1.5 text-xs text-zinc-500">
            <Zap className="h-3 w-3 text-zinc-400" />
            <span>Generating</span>
            <TypingIndicator />
          </div>
        )}

        {/* Retry button for empty/failed assistant responses */}
        {showRetry && onRetry && (
          <button
            onClick={onRetry}
            className="flex items-center gap-1.5 mt-2 text-xs text-zinc-500 hover:text-zinc-300 transition-colors rounded-lg px-2 py-1 hover:bg-zinc-800/60 border border-zinc-700/40"
          >
            <RotateCcw className="h-3 w-3" />
            Retry
          </button>
        )}

        {/* Meta info: timestamp + tokens + copy */}
        <div className="flex items-center gap-2 mt-1 opacity-0 group-hover:opacity-100 transition-opacity">
          <span className="text-[10px] text-zinc-600">{formatTime(message.timestamp)}</span>
          {message.usage && (
            <span className="text-[10px] text-zinc-600 font-mono">
              {message.usage.inputTokens + message.usage.outputTokens} tokens
            </span>
          )}
          {message.content && (
            <button
              onClick={handleCopy}
              className="text-zinc-600 hover:text-zinc-400 transition-colors p-0.5 rounded"
              title="Copy message"
            >
              {copied ? (
                <Check className="h-3 w-3 text-green-500" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* User avatar */}
      {isUser && (
        <div className="shrink-0 mt-1">
          <div className="h-8 w-8 rounded-lg bg-zinc-700 flex items-center justify-center">
            <User className="h-4 w-4 text-zinc-300" />
          </div>
        </div>
      )}
    </div>
  )
}
