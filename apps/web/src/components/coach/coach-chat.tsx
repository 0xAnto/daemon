import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, CalendarPlus, CalendarRange, ClipboardList, Dumbbell } from 'lucide-react'
import { Composer } from '@/components/chat/composer'
import { Message } from '@/components/chat/message'
import { Logo } from '@/components/logo'
import { ErrorState, LoadingState } from '@/components/page'
import { Button } from '@/components/ui/button'
import { weekCardMessage } from '@/lib/tools'
import { useChat } from '@/lib/use-chat'
import { useCoach } from '@/lib/use-coach'
import type { ChatMessage } from '@/types'

const starters = [
  { Icon: ClipboardList, title: 'See the workout for today', prompt: 'What is my workout today?' },
  { Icon: Dumbbell, title: 'Log a workout', prompt: 'I did bench press 3x5 at 80 kg today.' },
  { Icon: CalendarRange, title: 'Change this week', prompt: 'I cannot train on Thursday. Change my week.' },
  { Icon: CalendarPlus, title: 'Plan a 10K', prompt: 'Make a plan for my first 10K. I can run 3 times a week.' },
]

/** Distance from the end, in pixels, at which new text still scrolls into view. */
const NEAR_END = 80

/** The server keeps a stopped reply that changed data or asked for approval. Then a retry must not remove it here. */
function hasActions({ approvals, toolCalls }: ChatMessage): boolean {
  return approvals.length > 0 || toolCalls.some((c) => (c.result as { success?: unknown } | null | undefined)?.success === true)
}

/** The current chat of the coach, in the panel and on the full page. */
export function CoachChat({ hasWeekCard }: { hasWeekCard: boolean }) {
  const chat = useChat()
  const { session, promptKey, ask, remember } = useCoach()
  const sessionId = session.id
  const thread = chat.threads[sessionId]

  const messages = thread?.messages ?? []
  const last = messages.at(-1)
  const isStreaming = messages.some((m) => m.status === 'streaming')
  const isLoading = !session.isNew && (!thread || thread.history === 'loading')
  const weekCardId = useMemo(() => (hasWeekCard ? weekCardMessage(messages) : undefined), [hasWeekCard, messages])
  const { load, send, decide } = chat

  useEffect(() => {
    if (!session.isNew && !thread) load(sessionId)
  }, [session.isNew, sessionId, thread, load])

  const scroller = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const isPinned = useRef(true)
  const lastTop = useRef(0)
  const [showJump, setShowJump] = useState(false)

  const scrollToEnd = useCallback((behavior: ScrollBehavior) => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior })
  }, [])

  useLayoutEffect(() => {
    isPinned.current = true
    setShowJump(false)
  }, [sessionId])
  // Cards load after the text, so follow the height and not only the messages.
  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => isPinned.current && scrollToEnd('instant'))
    observer.observe(content.current!)
    return () => observer.disconnect()
  }, [scrollToEnd])

  const onDecide = useCallback(
    (approvalId: string, decision: 'approve' | 'reject') => decide(sessionId, approvalId, decision),
    [decide, sessionId],
  )

  const sendMessage = (text: string, replaceFrom?: string) => {
    isPinned.current = true
    remember(sessionId)
    send(sessionId, text, replaceFrom)
  }

  const lastUser = messages.findLast((m) => m.role === 'user')

  return (
    <>
      <ReplyStatus last={last} />
      <div className="relative min-h-0 flex-1">
        <div
          ref={scroller}
          className="h-full overflow-y-auto"
          onScroll={({ currentTarget: el }) => {
            // The content can grow before this event, so only a scroll up by the user releases the end.
            const isNearEnd = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_END
            if (isNearEnd) isPinned.current = true
            else if (el.scrollTop < lastTop.current) isPinned.current = false
            lastTop.current = el.scrollTop
            setShowJump(!isPinned.current)
          }}
        >
          <div ref={content} className="mx-auto flex min-h-full w-full max-w-3xl flex-col px-4 py-6">
            {isLoading ? (
              <LoadingState rows={4} className="h-16" />
            ) : thread?.history === 'error' ? (
              <ErrorState title="Could not load this chat" onRetry={() => load(sessionId)} />
            ) : messages.length === 0 ? (
              <Welcome onPick={ask} />
            ) : (
              <>
                <h2 className="sr-only">Messages</h2>
                <ol className="flex flex-col gap-6">
                  {messages.map((message) => (
                    <Message
                      key={message.id}
                      message={message}
                      hasWeekCard={message.id === weekCardId}
                      onRetry={
                        message === last && lastUser
                          ? () => sendMessage(lastUser.content, hasActions(message) ? undefined : lastUser.id)
                          : undefined
                      }
                      onDecide={onDecide}
                    />
                  ))}
                </ol>
              </>
            )}
          </div>
        </div>
        {showJump && (
          <Button
            variant="outline"
            size="sm"
            className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full shadow-md dark:bg-secondary"
            onClick={() => scrollToEnd('smooth')}
          >
            <ArrowDown />
            Jump to latest
          </Button>
        )}
      </div>
      <Composer
        key={`${sessionId}-${promptKey}`}
        initialText={chat.drafts.get(sessionId) ?? ''}
        unsent={thread?.unsent}
        isStreaming={isStreaming}
        disabled={isLoading || thread?.history === 'error'}
        onChange={(text) => chat.drafts.set(sessionId, text)}
        onSend={sendMessage}
        onStop={() => chat.stop(sessionId)}
      />
    </>
  )
}

/** Tells a screen reader when a reply starts and ends. It does not read each token. */
function ReplyStatus({ last }: { last?: ChatMessage }) {
  const [streamedId, setStreamedId] = useState<string>()
  useEffect(() => {
    if (last?.status === 'streaming') setStreamedId(last.id)
  }, [last])

  let text = ''
  if (last?.status === 'streaming') text = 'The coach writes a reply.'
  else if (last && last.id === streamedId && last.status === 'done') {
    text = `The coach replied: ${last.content.replace(/\[\[[^\]]*\]\]|[*_#`|]/g, '')}`
  }
  return (
    <div role="status" className="sr-only">
      {text}
    </div>
  )
}

function Welcome({ onPick }: { onPick: (prompt: string) => void }) {
  return (
    <div className="my-auto flex flex-col gap-6 py-6">
      <div className="flex flex-col items-center text-center">
        <Logo className="mb-3 size-10 text-done" />
        <h2 className="text-xl font-semibold text-balance">How can I help you train?</h2>
        <p className="mt-1.5 text-muted-foreground text-pretty">
          Log a workout, change your plan, or ask a training question.
        </p>
      </div>
      <ul className="grid gap-2 sm:grid-cols-[repeat(auto-fit,minmax(18rem,1fr))]">
        {starters.map(({ Icon, title, prompt }) => (
          <li key={title}>
            <Button
              variant="outline"
              className="group h-full w-full items-start justify-start gap-3 rounded-xl px-3.5 py-3 text-left whitespace-normal"
              onClick={() => onPick(prompt)}
            >
              <Icon className="mt-0.5 text-muted-foreground" />
              <span className="grid gap-0.5">
                <span>{title}</span>
                <span className="font-normal text-muted-foreground group-hover:text-foreground">{prompt}</span>
              </span>
            </Button>
          </li>
        ))}
      </ul>
    </div>
  )
}
