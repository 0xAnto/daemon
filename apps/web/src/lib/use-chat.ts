import { useState, useCallback, useRef, useEffect } from 'react'
import { api } from '@/lib/api'
import type { ChatMessage, ToolCallInfo, StreamChunk } from '@/types'

let messageCounter = 0
function generateId(): string {
  return `msg_${Date.now()}_${++messageCounter}`
}

const SESSION_KEY = 'daemon_session_id'

export function useChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [isStreaming, setIsStreaming] = useState(false)
  const [sessionId, setSessionId] = useState<string>(() => {
    return localStorage.getItem(SESSION_KEY) ?? crypto.randomUUID()
  })
  const [isLoadingHistory, setIsLoadingHistory] = useState(false)
  const abortRef = useRef<AbortController | null>(null)
  const initializedRef = useRef(false)

  // Abort an in-flight reply on unmount.
  useEffect(() => () => abortRef.current?.abort(), [])

  // Load existing session messages on mount
  useEffect(() => {
    if (initializedRef.current) return
    initializedRef.current = true

    const storedSessionId = localStorage.getItem(SESSION_KEY)

    if (storedSessionId) {
      setIsLoadingHistory(true)
      api.getSessionMessages(storedSessionId)
        .then((msgs) => {
          if (msgs.length > 0) {
            const recent = msgs.slice(-50)
            const loaded: ChatMessage[] = recent.map((m, i) => ({
              id: `hist_${i}`,
              role: m.role as 'user' | 'assistant',
              content: m.content,
              timestamp: new Date(m.createdAt),
            }))
            setMessages(loaded)
          }
        })
        .catch(() => {})
        .finally(() => setIsLoadingHistory(false))
    } else {
      // No stored session — persist the generated one
      localStorage.setItem(SESSION_KEY, sessionId)
    }
  }, [])

  const sendMessage = useCallback(
    async (text: string) => {
      if (isStreaming || !text.trim()) return

      // Add user message
      const userMessage: ChatMessage = {
        id: generateId(),
        role: 'user',
        content: text.trim(),
        timestamp: new Date(),
      }

      // Create placeholder assistant message
      const assistantId = generateId()
      const assistantMessage: ChatMessage = {
        id: assistantId,
        role: 'assistant',
        content: '',
        toolCalls: [],
        timestamp: new Date(),
        isStreaming: true,
      }

      setMessages((prev) => [...prev, userMessage, assistantMessage])
      setIsStreaming(true)
      const controller = new AbortController()
      abortRef.current = controller

      try {
        const stream = await api.chat(text.trim(), sessionId, controller.signal)
        const reader = stream.getReader()

        // Track tool calls in progress
        const activeToolCalls = new Map<string, ToolCallInfo>()

        while (true) {
          const { done, value: chunk } = await reader.read()
          if (done) break

          setMessages((prev) => {
            const updated = [...prev]
            const msgIndex = updated.findIndex((m) => m.id === assistantId)
            if (msgIndex === -1) return prev
            const msg = { ...updated[msgIndex] }

            switch (chunk.type) {
              case 'text_delta':
                msg.content += chunk.text
                break

              case 'tool_call_start': {
                const toolCall: ToolCallInfo = {
                  id: chunk.toolCallId,
                  name: chunk.toolName,
                  args: undefined,
                  status: 'calling',
                }
                activeToolCalls.set(chunk.toolCallId, toolCall)
                msg.toolCalls = [...(msg.toolCalls ?? []), toolCall]
                break
              }

              case 'tool_call_delta': {
                const tc = activeToolCalls.get(chunk.toolCallId)
                if (tc) {
                  // Accumulate partial args
                  const currentArgs =
                    typeof tc.args === 'string' ? tc.args : ''
                  tc.args = currentArgs + chunk.partialArgs
                  msg.toolCalls = msg.toolCalls?.map((t) =>
                    t.id === chunk.toolCallId ? { ...tc } : t
                  )
                }
                break
              }

              case 'tool_call_end': {
                const tc = activeToolCalls.get(chunk.toolCallId)
                if (tc) {
                  // Try to parse the accumulated args JSON
                  if (typeof tc.args === 'string') {
                    try {
                      tc.args = JSON.parse(tc.args)
                    } catch {
                      // Keep as string if not valid JSON
                    }
                  }
                  msg.toolCalls = msg.toolCalls?.map((t) =>
                    t.id === chunk.toolCallId ? { ...tc } : t
                  )
                }
                break
              }

              case 'tool_result': {
                const tc = activeToolCalls.get(chunk.toolCallId)
                if (tc) {
                  tc.result = chunk.result
                  tc.status = 'done'
                  msg.toolCalls = msg.toolCalls?.map((t) =>
                    t.id === chunk.toolCallId ? { ...tc } : t
                  )
                }
                break
              }

              case 'ui_mutation':
                window.dispatchEvent(new CustomEvent('ui-mutation', { detail: chunk.mutation }))
                break

              case 'done':
                msg.isStreaming = false
                msg.usage = chunk.usage
                break

              case 'error':
                msg.isStreaming = false
                msg.content += msg.content
                  ? `\n\n[Error: ${chunk.error}]`
                  : `[Error: ${chunk.error}]`
                break
            }

            updated[msgIndex] = msg
            return updated
          })
        }
      } catch (error) {
        if (controller.signal.aborted) return // cancelled on purpose: not a connection error
        setMessages((prev) => {
          const updated = [...prev]
          const msgIndex = updated.findIndex((m) => m.id === assistantId)
          if (msgIndex === -1) return prev
          const msg = { ...updated[msgIndex] }
          msg.isStreaming = false
          msg.content = msg.content || `[Connection error: ${error instanceof Error ? error.message : 'Unknown error'}]`
          updated[msgIndex] = msg
          return updated
        })
      } finally {
        setIsStreaming(false)
      }
    },
    [isStreaming, sessionId]
  )

  const retryLast = useCallback(async () => {
    if (isStreaming) return

    // Find the last user message
    const lastUserIndex = [...messages].reverse().findIndex((m) => m.role === 'user')
    if (lastUserIndex === -1) return

    const actualIndex = messages.length - 1 - lastUserIndex
    const lastUserMessage = messages[actualIndex]

    // Remove the last user+assistant pair and re-send
    setMessages((prev) => prev.slice(0, actualIndex))

    // Small delay to let state update before re-sending
    await new Promise((r) => setTimeout(r, 50))
    await sendMessage(lastUserMessage.content)
  }, [isStreaming, messages, sendMessage])

  const clearMessages = useCallback(() => {
    abortRef.current?.abort()
    setMessages([])
    const newId = crypto.randomUUID()
    setSessionId(newId)
    localStorage.setItem(SESSION_KEY, newId)
    api.createSession(newId).catch(() => {})
  }, [])

  const switchSession = useCallback(async (id: string) => {
    if (id === sessionId) return
    abortRef.current?.abort()
    setSessionId(id)
    localStorage.setItem(SESSION_KEY, id)
    setMessages([])
    setIsLoadingHistory(true)
    try {
      const msgs = await api.getSessionMessages(id)
      if (msgs.length > 0) {
        const recent = msgs.slice(-50)
        const loaded: ChatMessage[] = recent.map((m, i) => ({
          id: `hist_${i}`,
          role: m.role as 'user' | 'assistant',
          content: m.content,
          timestamp: new Date(m.createdAt),
        }))
        setMessages(loaded)
      }
    } catch {
      // ignore
    } finally {
      setIsLoadingHistory(false)
    }
  }, [sessionId])

  return {
    messages,
    sendMessage,
    isStreaming,
    isLoadingHistory,
    sessionId,
    clearMessages,
    switchSession,
    retryLast,
  }
}
