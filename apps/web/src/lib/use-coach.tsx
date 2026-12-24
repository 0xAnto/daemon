import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { useChat } from '@/lib/use-chat'
import { useMedia } from '@/lib/use-media'

const OPEN_KEY = 'coach-open'
const SESSION_KEY = 'coach-session'

interface CoachSession {
  id: string
  /** The server does not know this chat yet. */
  isNew: boolean
}

interface CoachContextValue {
  isOpen: boolean
  setOpen: (open: boolean) => void
  /** True if there is space for the panel next to the page. */
  isDocked: boolean
  /** The chat in the panel and on the full page. */
  session: CoachSession
  showChat: (id: string) => void
  /** Returns the id of the new chat. */
  newChat: () => string
  /** Opens the coach with this text in the composer. The user sends it. */
  ask: (prompt: string) => void
  /** Changes with each prompt, so that the composer reads it. */
  promptKey: number
  /** Opens the chat again after a reload. */
  remember: (id: string) => void
}

const CoachContext = createContext<CoachContextValue | null>(null)

const createSession = (): CoachSession => ({ id: crypto.randomUUID(), isNew: true })

export function CoachProvider({ children }: { children: ReactNode }) {
  const { drafts } = useChat()
  const isDocked = useMedia('(min-width: 1024px)')
  const [isOpen, setIsOpen] = useState(() => isDocked && localStorage.getItem(OPEN_KEY) === 'true')
  const [promptKey, setPromptKey] = useState(0)
  const lastPrompt = useRef('')
  const [session, setSession] = useState<CoachSession>(() => {
    const id = localStorage.getItem(SESSION_KEY)
    return id ? { id, isNew: false } : createSession()
  })

  const setOpen = useCallback(
    (open: boolean) => {
      setIsOpen(open)
      if (isDocked) localStorage.setItem(OPEN_KEY, String(open))
    },
    [isDocked],
  )
  const remember = useCallback((id: string) => localStorage.setItem(SESSION_KEY, id), [])
  const showChat = useCallback(
    (id: string) => {
      setSession((current) => (current.id === id ? current : { id, isNew: false }))
      remember(id)
    },
    [remember],
  )
  const newChat = useCallback(() => {
    const next = createSession()
    setSession(next)
    localStorage.removeItem(SESSION_KEY)
    return next.id
  }, [])
  const ask = useCallback(
    (prompt: string) => {
      // Keep the text that the user typed, but not an earlier prompt that is still the same.
      const typed = drafts.get(session.id) ?? ''
      const keep = typed.trim() !== '' && typed !== lastPrompt.current
      drafts.set(session.id, keep ? `${typed.trimEnd()}\n${prompt}` : prompt)
      lastPrompt.current = prompt
      setPromptKey((key) => key + 1)
      setOpen(true)
    },
    [drafts, session.id, setOpen],
  )

  const value = useMemo(
    () => ({ isOpen, setOpen, isDocked, session, showChat, newChat, ask, promptKey, remember }),
    [isOpen, setOpen, isDocked, session, showChat, newChat, ask, promptKey, remember],
  )
  return <CoachContext value={value}>{children}</CoachContext>
}

export function useCoach() {
  const coach = useContext(CoachContext)
  if (!coach) throw new Error('useCoach must be used in a CoachProvider')
  return coach
}
