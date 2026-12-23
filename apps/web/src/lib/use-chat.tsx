import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { api, ApiError } from '@/lib/api'
import { chatReducer, newMessage, type Threads } from '@/lib/chat-state'
import { applyMutation } from '@/lib/dashboard-layout'
import { syncPlanFromCoach } from '@/lib/plan-actions'
import { PLAN_TOOLS, resultStatus } from '@/lib/tools'
import { refresh } from '@/lib/use-query'
import type { ChatMessage } from '@/types'

interface ChatContextValue {
  threads: Threads
  load: (sessionId: string) => void
  /** `replaceFrom` is the id of a user message. That message and all later ones are removed first. */
  send: (sessionId: string, text: string, replaceFrom?: string) => void
  stop: (sessionId: string) => void
  forget: (sessionId: string) => void
  decide: (sessionId: string, approvalId: string, decision: 'approve' | 'reject') => void
  /** Unsent composer text for each session. */
  drafts: Map<string, string>
}

const ChatContext = createContext<ChatContextValue | null>(null)

/** Holds the threads above the router, so that a reply continues when the user opens a different page. */
export function ChatProvider({ children }: { children: ReactNode }) {
  const [threads, dispatch] = useReducer(chatReducer, {})
  const streams = useRef(new Map<string, AbortController>())
  const drafts = useRef(new Map<string, string>())

  useEffect(() => {
    const active = streams.current
    return () => active.forEach((controller) => controller.abort())
  }, [])

  const load = useCallback(async (sessionId: string) => {
    dispatch({ type: 'load', sessionId })
    try {
      const [rows, approvals] = await Promise.all([api.getMessages(sessionId), api.getApprovals(sessionId)])
      const messages: ChatMessage[] = rows.map(({ id, role, content, metadata, createdAt }) =>
        newMessage(role, content, {
          id,
          createdAt,
          runId: metadata?.runId,
          sources: metadata?.sources ?? [],
          toolCalls: metadata?.toolCalls ?? [],
        }),
      )
      if (approvals.length > 0) {
        if (messages.at(-1)?.role !== 'assistant') messages.push(newMessage('assistant', ''))
        messages[messages.length - 1].approvals = approvals
      }
      dispatch({ type: 'loaded', sessionId, messages })
    } catch {
      dispatch({ type: 'load_failed', sessionId })
    }
  }, [])

  const send = useCallback(async (sessionId: string, text: string, replaceFrom?: string) => {
    if (streams.current.has(sessionId)) return
    const replyId = crypto.randomUUID()
    const controller = new AbortController()
    streams.current.set(sessionId, controller)
    dispatch({ type: 'send', sessionId, text, replyId, replaceFrom })

    const planCalls = new Set<string>()
    let accepted = false
    let finished = false
    try {
      const chunks = await api.chat(text, sessionId, controller.signal)
      accepted = true
      refresh('sessions')
      for await (const chunk of chunks) {
        if (chunk.type === 'ui_mutation') applyMutation(chunk.mutation)
        if (chunk.type === 'tool_call_start' && PLAN_TOOLS.includes(chunk.toolName)) planCalls.add(chunk.toolCallId)
        if (chunk.type === 'tool_result' && planCalls.has(chunk.toolCallId) && resultStatus(chunk.result) === 'done') {
          void syncPlanFromCoach()
        }
        dispatch({ type: 'chunk', sessionId, replyId, chunk })
        if (chunk.type === 'done' || chunk.type === 'error') {
          finished = true
          break
        }
      }
      if (!finished) throw new ApiError('The connection closed before the reply was complete.', 0)
    } catch (err) {
      if (controller.signal.aborted) {
        dispatch({ type: 'end', sessionId, replyId, status: 'stopped' })
      } else {
        const error = err instanceof ApiError ? err.message : 'The connection to the server broke.'
        if (accepted) dispatch({ type: 'end', sessionId, replyId, status: 'error', error })
        else dispatch({ type: 'not_sent', sessionId, replyId, text, error })
      }
    } finally {
      streams.current.delete(sessionId)
      refresh()
    }
  }, [])

  const stop = useCallback((sessionId: string) => streams.current.get(sessionId)?.abort(), [])

  const forget = useCallback((sessionId: string) => {
    streams.current.get(sessionId)?.abort()
    drafts.current.delete(sessionId)
    dispatch({ type: 'forget', sessionId })
  }, [])

  const decide = useCallback(async (sessionId: string, approvalId: string, decision: 'approve' | 'reject') => {
    dispatch({ type: 'approval', sessionId, approvalId, patch: { status: 'working', error: undefined } })
    try {
      const { approval, message } = await api.decide(approvalId, decision)
      // The preview of this request must go away before the refresh, because the server has it only while it waits.
      flushSync(() =>
        dispatch({ type: 'approval', sessionId, approvalId, patch: { status: approval.status }, reply: message }),
      )
      await syncPlanFromCoach()
      refresh()
    } catch (err) {
      const { message, status } = err as ApiError
      const patch = status === 409 ? { status: 'stale' as const } : { status: 'pending' as const, error: message }
      dispatch({ type: 'approval', sessionId, approvalId, patch })
    }
  }, [])

  const value = useMemo(
    () => ({ threads, load, send, stop, forget, decide, drafts: drafts.current }),
    [threads, load, send, stop, forget, decide],
  )
  return <ChatContext value={value}>{children}</ChatContext>
}

export function useChat() {
  const chat = useContext(ChatContext)
  if (!chat) throw new Error('useChat must be used in a ChatProvider')
  return chat
}
