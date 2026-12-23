import { useRef } from 'react'

/** Radix gives the focus back to the trigger of a dialog. Use this for a dialog that has no trigger. */
export function useReturnFocus() {
  const opener = useRef<HTMLElement | null>(null)
  return {
    onOpenAutoFocus: () => {
      const active = document.activeElement as HTMLElement | null
      const menuTrigger = active?.closest('[role=menu]')?.getAttribute('aria-labelledby')
      opener.current = menuTrigger ? document.getElementById(menuTrigger) : active
    },
    onCloseAutoFocus: (event: Event) => {
      event.preventDefault()
      const target = opener.current?.isConnected ? opener.current : document.getElementById('content')
      target?.focus()
    },
  }
}
