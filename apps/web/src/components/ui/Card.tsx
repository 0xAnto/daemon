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
        'bg-zinc-900 border border-zinc-800 rounded-xl shadow-lg',
        paddingMap[padding],
        hover && 'transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-xl',
        glow && 'hover:border-daemon-500/30 hover:shadow-daemon-500/5',
        className,
      )}
    >
      {children}
    </div>
  )
}
