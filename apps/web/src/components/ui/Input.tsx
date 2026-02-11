import { type InputHTMLAttributes, type ReactNode, forwardRef } from 'react'
import clsx from 'clsx'

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
  icon?: ReactNode
  className?: string
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  function Input({ label, error, icon, className, id, ...props }, ref) {
    const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined)

    return (
      <div className={clsx('flex flex-col gap-1.5', className)}>
        {label && (
          <label
            htmlFor={inputId}
            className="text-sm font-medium text-zinc-300"
          >
            {label}
          </label>
        )}
        <div className="relative">
          {icon && (
            <div className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500">
              {icon}
            </div>
          )}
          <input
            ref={ref}
            id={inputId}
            className={clsx(
              'w-full rounded-lg border bg-zinc-900 px-3 py-2 text-sm text-zinc-100',
              'placeholder:text-zinc-500',
              'transition-colors duration-150',
              'focus:outline-none focus:ring-2 focus:ring-daemon-500 focus:ring-offset-1 focus:ring-offset-zinc-950',
              'disabled:opacity-50 disabled:cursor-not-allowed',
              icon && 'pl-10',
              error
                ? 'border-red-500/50 focus:ring-red-500'
                : 'border-zinc-800 hover:border-zinc-700',
            )}
            {...props}
          />
        </div>
        {error && (
          <p className="text-xs text-red-400">{error}</p>
        )}
      </div>
    )
  },
)
