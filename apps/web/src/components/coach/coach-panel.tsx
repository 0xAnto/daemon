import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Maximize2, SquarePen, X } from 'lucide-react'
import { ChatHistory } from '@/components/coach/chat-history'
import { CoachChat } from '@/components/coach/coach-chat'
import { Logo } from '@/components/logo'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useChat } from '@/lib/use-chat'
import { useCoach } from '@/lib/use-coach'

const isMac = /mac/i.test(navigator.platform)
const SHORTCUT = isMac ? '⌘J' : 'Ctrl J'
const PAGES_WITH_BOARD = ['/', '/plan']

const isChatPage = (pathname: string) => pathname.startsWith('/chat/')

/** The header button on a wide screen, or the floating button on a phone. */
function focusOpener() {
  const buttons = document.querySelectorAll<HTMLElement>('[data-open-coach]')
  ;[...buttons].find((button) => button.getClientRects().length > 0)?.focus()
}

/** The coach next to the page, or over it on a small screen. The full chat page has its own view. */
export function CoachPanel() {
  const { pathname } = useLocation()
  const { isOpen, setOpen, isDocked } = useCoach()
  const isFullPage = isChatPage(pathname)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'j' || !(event.metaKey || event.ctrlKey) || event.shiftKey || event.altKey) return
      event.preventDefault()
      if (!isFullPage) setOpen(!isOpen)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isOpen, isFullPage, setOpen])

  // A link in the sheet opens a page behind it.
  useEffect(() => {
    if (!isDocked) setOpen(false)
    // Only when the page changes.
  }, [pathname])

  if (isFullPage) return null
  if (isDocked) {
    return (
      isOpen && (
        <aside aria-label="Coach" className="flex h-dvh w-[clamp(22rem,29vw,27rem)] shrink-0 flex-col border-l bg-background">
          <Panel pathname={pathname} />
        </aside>
      )
    )
  }
  return (
    <>
      {/* In the middle, because the menu buttons of the cards are on the right. */}
      <Button
        className="fixed bottom-4 left-1/2 z-20 h-12 -translate-x-1/2 rounded-full px-5 text-base shadow-lg md:hidden"
        aria-label="Open the coach"
        data-open-coach
        onClick={() => setOpen(true)}
      >
        <Logo className="size-6" />
        Coach
      </Button>
      <Sheet open={isOpen} onOpenChange={setOpen}>
        <SheetContent
          showCloseButton={false}
          className="w-full! max-w-none! gap-0 bg-background sm:max-w-lg!"
          onOpenAutoFocus={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => {
            e.preventDefault()
            focusOpener()
          }}
        >
          <SheetTitle className="sr-only">Coach</SheetTitle>
          <SheetDescription className="sr-only">Chat with your coach.</SheetDescription>
          <Panel pathname={pathname} />
        </SheetContent>
      </Sheet>
    </>
  )
}

function Panel({ pathname }: { pathname: string }) {
  const navigate = useNavigate()
  const { threads } = useChat()
  const { session, showChat, newChat, setOpen } = useCoach()
  const hasMessages = !session.isNew || (threads[session.id]?.messages.length ?? 0) > 0
  return (
    <>
      <header className="flex min-h-14 shrink-0 items-center gap-0.5 border-b py-1 pr-2 pl-4">
        <h2 className="flex min-w-0 flex-1 items-center gap-2 font-semibold">
          <Logo className="size-5 shrink-0 text-done" />
          Coach
        </h2>
        <Button variant="ghost" size="icon-sm" aria-label="New chat" title="New chat" disabled={!hasMessages} onClick={newChat}>
          <SquarePen />
        </Button>
        <ChatHistory onSelect={showChat} onDeleted={newChat} />
        {hasMessages && (
          <Button
            variant="ghost"
            size="icon-sm"
            className="max-lg:hidden"
            aria-label="Open the chat as a full page"
            title="Open the chat as a full page"
            onClick={() => navigate(`/chat/${session.id}`)}
          >
            <Maximize2 />
          </Button>
        )}
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Close the coach"
          title={`Close the coach (${SHORTCUT})`}
          onClick={() => {
            setOpen(false)
            requestAnimationFrame(focusOpener)
          }}
        >
          <X />
        </Button>
      </header>
      <CoachChat hasWeekCard={!PAGES_WITH_BOARD.includes(pathname)} />
    </>
  )
}

/** The button in the header of each page. */
export function CoachButton() {
  const { isOpen, setOpen } = useCoach()
  const { pathname } = useLocation()
  if (isOpen || isChatPage(pathname)) return null
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button data-open-coach size="sm" className="px-3 max-md:hidden" onClick={() => setOpen(true)}>
          <Logo />
          Coach
        </Button>
      </TooltipTrigger>
      <TooltipContent>Open the coach ({SHORTCUT})</TooltipContent>
    </Tooltip>
  )
}
