import { resultStatus } from '@/lib/tools'
import type { ApprovalItem, ChatMessage, Source, StreamChunk, ToolCall } from '@/types'

export interface Thread {
  history: 'loading' | 'ready' | 'error'
  messages: ChatMessage[]
  /** The server did not accept this message. The composer shows it again. */
  unsent?: { text: string; error: string }
}

export type Threads = Record<string, Thread>

export type ChatAction = { sessionId: string } & (
  | { type: 'load' }
  | { type: 'loaded'; messages: ChatMessage[] }
  | { type: 'load_failed' }
  | { type: 'send'; text: string; replyId: string; replaceFrom?: string }
  | { type: 'not_sent'; text: string; error: string; replyId: string }
  | { type: 'chunk'; replyId: string; chunk: StreamChunk }
  | { type: 'end'; replyId: string; status: 'stopped' | 'error'; error?: string }
  | { type: 'approval'; approvalId: string; patch: Partial<ApprovalItem>; reply?: string }
  | { type: 'forget' }
)

export function newMessage(role: ChatMessage['role'], content: string, fields?: Partial<ChatMessage>): ChatMessage {
  return {
    id: crypto.randomUUID(),
    role,
    content,
    status: 'done',
    toolCalls: [],
    sources: [],
    approvals: [],
    createdAt: new Date().toISOString(),
    ...fields,
  }
}

function parseArgs(args: unknown): unknown {
  if (typeof args !== 'string') return args
  try {
    return JSON.parse(args)
  } catch {
    return args
  }
}

function readSources(result: unknown): Source[] {
  const results = (result as { results?: unknown } | null)?.results
  return Array.isArray(results) ? results.filter((r) => typeof r?.id === 'string') : []
}

export function applyChunk(message: ChatMessage, chunk: StreamChunk): ChatMessage {
  const updateCall = (id: string, update: (call: ToolCall) => ToolCall) => ({
    ...message,
    toolCalls: message.toolCalls.map((call) => (call.id === id ? update(call) : call)),
  })

  switch (chunk.type) {
    case 'text_delta':
      return { ...message, content: message.content + chunk.text }
    case 'tool_call_start':
      return {
        ...message,
        toolCalls: [...message.toolCalls, { id: chunk.toolCallId, name: chunk.toolName, status: 'running' }],
      }
    case 'tool_call_delta':
      return updateCall(chunk.toolCallId, (call) => ({ ...call, args: `${call.args ?? ''}${chunk.partialArgs}` }))
    case 'tool_call_end':
      return updateCall(chunk.toolCallId, (call) => ({ ...call, args: parseArgs(call.args) }))
    case 'tool_result': {
      const name = message.toolCalls.find((call) => call.id === chunk.toolCallId)?.name
      return {
        ...updateCall(chunk.toolCallId, (call) => ({
          ...call,
          result: chunk.result,
          status: resultStatus(chunk.result),
        })),
        sources: name === 'search_knowledge' ? [...message.sources, ...readSources(chunk.result)] : message.sources,
      }
    }
    case 'approval_required':
      return { ...message, approvals: [...message.approvals, chunk.approval] }
    case 'done':
      return { ...message, status: 'done', runId: chunk.runId }
    case 'error':
      return { ...endReply(message), status: 'error', error: chunk.error }
    case 'ui_mutation':
      return message
  }
}

function endReply(message: ChatMessage): ChatMessage {
  return {
    ...message,
    toolCalls: message.toolCalls.map((call) => (call.status === 'running' ? { ...call, status: 'failed' } : call)),
  }
}

const emptyThread: Thread = { history: 'ready', messages: [] }

export function chatReducer(threads: Threads, action: ChatAction): Threads {
  // A stream can end after its session is deleted.
  if (!threads[action.sessionId] && action.type !== 'load' && action.type !== 'send') return threads

  const thread = threads[action.sessionId] ?? emptyThread
  const set = (next: Partial<Thread>): Threads => ({ ...threads, [action.sessionId]: { ...thread, ...next } })
  const updateMessage = (id: string, update: (message: ChatMessage) => ChatMessage) =>
    set({ messages: thread.messages.map((m) => (m.id === id ? update(m) : m)) })

  switch (action.type) {
    case 'load':
      return set({ history: 'loading' })
    case 'loaded':
      return thread.history === 'loading' ? set({ history: 'ready', messages: action.messages }) : threads
    case 'load_failed':
      return set({ history: 'error' })
    case 'send': {
      const end = thread.messages.findIndex((m) => m.id === action.replaceFrom)
      const before = end === -1 ? thread.messages : thread.messages.slice(0, end)
      return set({
        unsent: undefined,
        messages: [
          ...before,
          newMessage('user', action.text),
          newMessage('assistant', '', { id: action.replyId, status: 'streaming' }),
        ],
      })
    }
    case 'not_sent': {
      const reply = thread.messages.findIndex((m) => m.id === action.replyId)
      return set({
        unsent: { text: action.text, error: action.error },
        messages: thread.messages.filter((_, i) => i !== reply && i !== reply - 1),
      })
    }
    case 'chunk':
      return updateMessage(action.replyId, (m) => applyChunk(m, action.chunk))
    case 'end':
      return updateMessage(action.replyId, (m) => ({ ...endReply(m), status: action.status, error: action.error }))
    case 'approval': {
      const messages = thread.messages.map((m) =>
        m.approvals.some((a) => a.id === action.approvalId)
          ? { ...m, approvals: m.approvals.map((a) => (a.id === action.approvalId ? { ...a, ...action.patch } : a)) }
          : m,
      )
      return set({ messages: action.reply ? [...messages, newMessage('assistant', action.reply)] : messages })
    }
    case 'forget': {
      const { [action.sessionId]: _, ...rest } = threads
      return rest
    }
  }
}
