import type { ComponentProps } from 'react'
import { Logo } from '@/components/logo'
import { Button } from '@/components/ui/button'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu'
import { useCoach } from '@/lib/use-coach'

/** Opens the coach with this text in the composer. The user sends it. */
export function AskButton({ prompt, onClick, ...props }: { prompt: string } & ComponentProps<typeof Button>) {
  const { ask } = useCoach()
  return (
    <Button
      variant="outline"
      onClick={(e) => {
        onClick?.(e)
        ask(prompt)
      }}
      {...props}
    />
  )
}

export function AskItem({ prompt, onSelect }: { prompt: string; onSelect?: () => void }) {
  const { ask } = useCoach()
  return (
    <DropdownMenuItem
      onSelect={() => {
        onSelect?.()
        // The menu gives the focus back when it closes. The composer takes it after that.
        setTimeout(() => ask(prompt))
      }}
    >
      <Logo className="size-4" />
      Ask the coach
    </DropdownMenuItem>
  )
}
