import { type ButtonHTMLAttributes, type ReactNode } from 'react'
import clsx from 'clsx'
import { Spinner } from './Spinner'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  size?: 'sm' | 'md' | 'lg'
  loading?: boolean
  icon?: ReactNode
  className?: string
}

const variantStyles = {
  primary:
    'bg-gradient-to-b from-daemon-500 to-daemon-600 text-white hover:from-daemon-400 hover:to-daemon-500 active:from-daemon-600 active:to-daemon-700 shadow-sm shadow-daemon-900/30',
  secondary:
    'bg-zinc-800/80 text-zinc-200 hover:bg-zinc-700/80 active:bg-zinc-600/80 border border-zinc-700/60 hover:border-zinc-600/60',
  ghost:
    'bg-transparent text-zinc-400 hover:bg-zinc-800/60 hover:text-zinc-200',
  danger:
    'bg-red-500/10 text-red-400 hover:bg-red-500/20 active:bg-red-500/25 border border-red-500/20',
} as const

const sizeStyles = {
  sm: 'px-3 py-1.5 text-xs gap-1.5 rounded-lg',
  md: 'px-4 py-2 text-sm gap-2 rounded-lg',
  lg: 'px-6 py-3 text-base gap-2.5 rounded-xl',
} as const

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  icon,
  children,
  className,
  disabled,
  ...props
}: ButtonProps) {
  return (
    <button
      className={clsx(
        'inline-flex items-center justify-center font-medium transition-all duration-200',
        'focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-daemon-500/50 focus-visible:ring-offset-1 focus-visible:ring-offset-zinc-950',
        'disabled:opacity-40 disabled:cursor-not-allowed disabled:saturate-50',
        variantStyles[variant],
        sizeStyles[size],
        className,
      )}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? (
        <Spinner size="sm" />
      ) : icon ? (
        <span className="shrink-0">{icon}</span>
      ) : null}
      {children}
    </button>
  )
}
