import { useEffect, useRef, useState } from 'react'
import { ArrowUp, CircleAlert, Square } from 'lucide-react'
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupText, InputGroupTextarea } from '@/components/ui/input-group'
import type { Thread } from '@/lib/chat-state'

interface ComposerProps {
  initialText: string
  unsent?: Thread['unsent']
  isStreaming: boolean
  disabled: boolean
  onChange: (text: string) => void
  onSend: (text: string) => void
  onStop: () => void
}

export function Composer({ initialText, unsent, isStreaming, disabled, onChange, onSend, onStop }: ComposerProps) {
  const [text, setTextState] = useState(initialText)
  const input = useRef<HTMLTextAreaElement>(null)
  const canSend = text.trim() !== '' && !disabled

  const setText = (next: string) => {
    setTextState(next)
    onChange(next)
  }

  // On touch screens, focus opens the keyboard over the page.
  const focusInput = () => {
    if (window.matchMedia('(pointer: fine)').matches) input.current?.focus()
  }

  useEffect(() => {
    focusInput()
    input.current?.setSelectionRange(initialText.length, initialText.length)
  }, []) // Only on mount: `initialText` changes while the user types.

  // Give back a message that the server did not accept, but keep newer text.
  useEffect(() => {
    if (unsent && !input.current?.value) setText(unsent.text)
  }, [unsent])

  const submit = () => {
    if (!canSend || isStreaming) return
    onSend(text.trim())
    setText('')
    focusInput()
  }

  return (
    <form
      className="mx-auto w-full max-w-3xl px-4 pt-2 pb-4"
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      {unsent && (
        <p role="alert" className="mb-2 flex items-start gap-2 text-sm text-destructive">
          <CircleAlert className="mt-0.5 size-4 shrink-0" />
          <span>Your message was not sent. {unsent.error} Send it again to retry.</span>
        </p>
      )}
      <InputGroup className="h-auto rounded-2xl has-[textarea:focus-visible]:border-foreground! has-[textarea:focus-visible]:ring-0!">
        <InputGroupTextarea
          ref={input}
          rows={1}
          aria-label="Message to the coach"
          placeholder="Log a workout or ask a question"
          className="max-h-48 min-h-11 px-4 pt-3 text-base md:text-base"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              submit()
            }
          }}
        />
        <InputGroupAddon align="block-end">
          <InputGroupText className="pl-1.5 text-xs font-normal pointer-coarse:invisible">
            Enter to send, Shift + Enter for a new line
          </InputGroupText>
          {isStreaming ? (
            // Without a key, React reuses this button as the submit button, and the same click sends the draft.
            <InputGroupButton
              key="stop"
              className="ml-auto rounded-full"
              variant="default"
              size="icon-sm"
              aria-label="Stop the reply"
              onClick={() => {
                onStop()
                focusInput()
              }}
            >
              <Square className="fill-current" />
            </InputGroupButton>
          ) : (
            <InputGroupButton
              key="send"
              className="ml-auto rounded-full"
              type="submit"
              variant="default"
              size="icon-sm"
              aria-label="Send message"
              disabled={!canSend}
            >
              <ArrowUp />
            </InputGroupButton>
          )}
        </InputGroupAddon>
      </InputGroup>
    </form>
  )
}
