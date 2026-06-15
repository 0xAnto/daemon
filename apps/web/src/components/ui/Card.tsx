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
        'rounded-2xl border border-white/[0.07] bg-white/[0.02]',
        paddingMap[padding],
        hover && 'transition-colors duration-300 ease-out hover:border-white/[0.14] hover:bg-white/[0.035]',
        glow && 'hover:border-white/20',
        className,
      )}
    >
      {children}
    </div>
  )
}
