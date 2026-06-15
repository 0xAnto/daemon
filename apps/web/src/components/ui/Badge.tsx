import { type ReactNode } from 'react'
import clsx from 'clsx'

interface BadgeProps {
  children: ReactNode
  variant?: 'default' | 'success' | 'warning' | 'danger' | 'info'
  size?: 'sm' | 'md'
  className?: string
}

const variantStyles = {
  default: 'bg-white/[0.05] text-zinc-300 border-white/10',
  success: 'bg-white/[0.05] text-zinc-200 border-white/10',
  warning: 'bg-white/[0.05] text-zinc-300 border-white/10',
  danger: 'bg-white/[0.05] text-zinc-400 border-white/10',
  info: 'bg-white/[0.06] text-zinc-200 border-white/12',
} as const

const sizeStyles = {
  sm: 'px-1.5 py-0.5 text-[10px]',
  md: 'px-2.5 py-0.5 text-xs',
} as const

export function Badge({
  children,
  variant = 'default',
  size = 'md',
  className,
}: BadgeProps) {
  return (
    <span
      className={clsx(
        'inline-flex items-center font-medium rounded-full border',
        variantStyles[variant],
        sizeStyles[size],
        className,
      )}
    >
      {children}
    </span>
  )
}
