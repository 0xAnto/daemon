import { type ReactNode } from 'react'
import clsx from 'clsx'

interface CardProps {
  children: ReactNode
  className?: string
  hover?: boolean
  glow?: boolean
  padding?: 'none' | 'sm' | 'md' | 'lg'
}

const paddingMap = {
  none: '',
  sm: 'p-3',
  md: 'p-5',
  lg: 'p-7',
} as const

export function Card({
  children,
  className,
  hover = false,
  glow = false,
  padding = 'md',
}: CardProps) {
  return (
    <div
      className={clsx(
        'bg-zinc-900/70 backdrop-blur-sm border border-zinc-800/60 rounded-xl',
        'shadow-lg shadow-black/20',
        paddingMap[padding],
        hover && 'transition-all duration-300 ease-out hover:-translate-y-0.5 hover:shadow-xl hover:shadow-black/30 hover:border-zinc-700/60',
        glow && 'hover:border-daemon-500/25 hover:shadow-daemon-500/5',
        className,
      )}
    >
      {children}
    </div>
  )
}
