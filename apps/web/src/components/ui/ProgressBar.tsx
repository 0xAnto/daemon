import clsx from 'clsx'

interface ProgressBarProps {
  value: number
  max?: number
  color?: string
  label?: string
  showPercent?: boolean
  className?: string
}

export function ProgressBar({
  value,
  max = 100,
  color = 'bg-daemon-500',
  label,
  showPercent = false,
  className,
}: ProgressBarProps) {
  const percent = Math.min(100, Math.max(0, (value / max) * 100))

  return (
    <div className={clsx('flex flex-col gap-1.5', className)}>
      {(label || showPercent) && (
        <div className="flex items-center justify-between text-xs">
          {label && <span className="text-zinc-400">{label}</span>}
          {showPercent && (
            <span className="text-zinc-500 font-medium tabular-nums">
              {Math.round(percent)}%
            </span>
          )}
        </div>
      )}
      <div className="h-2 w-full rounded-full bg-zinc-800 overflow-hidden">
        <div
          className={clsx(
            'h-full rounded-full transition-all duration-500 ease-out',
            color,
          )}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  )
}
