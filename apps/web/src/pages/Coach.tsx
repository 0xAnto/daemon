import { useLayoutEffect } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Minimize2, SquarePen } from 'lucide-react'
import { ChatHistory, chatTitle } from '@/components/coach/chat-history'
import { CoachChat } from '@/components/coach/coach-chat'
import { PageHeader } from '@/components/page'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api'
import { useCoach } from '@/lib/use-coach'
import { useQuery } from '@/lib/use-query'

/** The chat of the coach as a full page. */
export default function Coach() {
  const { sessionId = '' } = useParams()
  const navigate = useNavigate()
  const { session, showChat, newChat, setOpen } = useCoach()
  const { data: sessions } = useQuery('sessions', api.getSessions)
  const current = sessions?.find((s) => s.session_id === sessionId)

  useLayoutEffect(() => showChat(sessionId), [sessionId, showChat])

  const startChat = () => navigate(`/chat/${newChat()}`)

  return (
    <>
      <PageHeader
        title={current ? chatTitle(current) : 'Coach'}
        actions={
          <>
            <Button variant="ghost" size="icon-sm" aria-label="New chat" title="New chat" onClick={startChat}>
              <SquarePen />
            </Button>
            <ChatHistory onSelect={(id) => navigate(`/chat/${id}`)} onDeleted={startChat} />
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Show the chat in the side panel"
              title="Show the chat in the side panel"
              onClick={() => {
                navigate('/')
                setOpen(true)
              }}
            >
              <Minimize2 />
            </Button>
          </>
        }
      />
      {session.id === sessionId && <CoachChat hasWeekCard />}
    </>
  )
}
