import { useId } from 'react'
import { cn } from 'cn'

interface ChoiceGroupProps<T extends string> {
  legend: string
  /** Shown only to a screen reader. */
  isLegendHidden?: boolean
  options: { value: T; label: string; detail?: string }[]
  value?: T
  onChange: (value: T) => void
  className?: string
}

/** One answer from a short list, with all answers in view. */
export function ChoiceGroup<T extends string>({ legend, isLegendHidden, options, value, onChange, className }: ChoiceGroupProps<T>) {
  const name = useId()
  return (
    <fieldset className="min-w-0">
      <legend className={isLegendHidden ? 'sr-only' : 'mb-3 text-base font-semibold'}>{legend}</legend>
      <div className={cn('grid gap-2', className)}>
        {options.map((option) => (
          <label
            key={option.value}
            className="flex min-h-9 cursor-pointer items-start gap-2.5 rounded-lg bg-background px-3 py-2 text-sm ring-1 ring-foreground/15 transition-shadow hover:ring-foreground/40 has-checked:ring-2 has-checked:ring-foreground has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-foreground dark:bg-input/20 pointer-coarse:min-h-11 pointer-coarse:py-3"
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
              className="mt-0.5 size-4 shrink-0 accent-primary outline-none!"
            />
            <span className="grid gap-0.5">
              <span className="font-medium">{option.label}</span>
              {option.detail && <span className="text-muted-foreground">{option.detail}</span>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
