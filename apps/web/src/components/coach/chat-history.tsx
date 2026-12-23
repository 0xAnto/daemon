import { useState } from 'react'
import { History, MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { ConfirmDelete } from '@/components/confirm-delete'
import { EditDialog } from '@/components/edit-dialog'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { api } from '@/lib/api'
import { formatRelativeDay } from '@/lib/format'
import { useChat } from '@/lib/use-chat'
import { useCoach } from '@/lib/use-coach'
import { refresh, useQuery } from '@/lib/use-query'
import type { Session } from '@/types'

export const chatTitle = (session: Session) => session.title || session.first_message || 'New chat'

interface ChatHistoryProps {
  onSelect: (sessionId: string) => void
  /** The open chat does not exist any more. */
  onDeleted: () => void
}

export function ChatHistory({ onSelect, onDeleted }: ChatHistoryProps) {
  const chat = useChat()
  const { session: current } = useCoach()
  const { data: sessions, error, reload } = useQuery('sessions', api.getSessions)
  const [isOpen, setIsOpen] = useState(false)
  const [renaming, setRenaming] = useState<Session>()
  const [deleting, setDeleting] = useState<Session>()

  const remove = async ({ session_id: id }: Session) => {
    try {
      await api.deleteSession(id)
      chat.forget(id)
      refresh('sessions')
      if (id === current.id) onDeleted()
    } catch (err) {
      toast.error('Could not delete the chat.', { description: (err as Error).message })
    }
  }

  return (
    <>
      <Popover open={isOpen} onOpenChange={setIsOpen}>
        <PopoverTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="Chat history" title="Chat history">
            <History />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="flex max-h-[min(28rem,70dvh)] w-80 flex-col gap-1 overflow-y-auto p-1.5">
          <h2 className="px-2 pt-1 pb-0.5 text-xs text-muted-foreground">Chats</h2>
          {!sessions && error && (
            <div className="flex flex-col items-start gap-2 p-2 text-sm">
              Could not load the chats.
              <Button variant="outline" size="sm" onClick={reload}>
                Retry
              </Button>
            </div>
          )}
          {sessions?.length === 0 && <p className="p-2 text-sm text-muted-foreground">Your chats show here.</p>}
          <ul>
            {sessions?.map((session) => (
              <li key={session.session_id} className="flex items-center">
                <Button
                  variant="ghost"
                  size="sm"
                  aria-current={session.session_id === current.id ? 'true' : undefined}
                  className="min-w-0 flex-1 justify-between gap-3 px-2 font-normal aria-[current]:bg-muted aria-[current]:font-medium"
                  onClick={() => {
                    setIsOpen(false)
                    onSelect(session.session_id)
                  }}
                >
                  <span className="truncate">{chatTitle(session)}</span>
                  <span className="text-xs font-normal text-muted-foreground">{formatRelativeDay(session.last_message_at)}</span>
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon-sm" aria-label={`Options for ${chatTitle(session)}`}>
                      <MoreHorizontal />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem
                      onSelect={() => {
                        setIsOpen(false)
                        setRenaming(session)
                      }}
                    >
                      <Pencil />
                      Rename
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      variant="destructive"
                      onSelect={() => {
                        setIsOpen(false)
                        setDeleting(session)
                      }}
                    >
                      <Trash2 />
                      Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </li>
            ))}
          </ul>
        </PopoverContent>
      </Popover>
      {renaming && (
        <EditDialog
          title="Rename chat"
          description="Give this chat a name that is easy to find."
          value={chatTitle(renaming)}
          onClose={() => setRenaming(undefined)}
          onSave={async (title) => {
            await api.renameSession(renaming.session_id, title)
            refresh('sessions')
          }}
        />
      )}
      <ConfirmDelete
        open={Boolean(deleting)}
        onOpenChange={() => setDeleting(undefined)}
        title="Delete this chat?"
        description={`"${deleting ? chatTitle(deleting) : ''}" and its messages are removed. You cannot undo this. Your workouts and your plan stay.`}
        onConfirm={() => deleting && remove(deleting)}
      />
    </>
  )
}
