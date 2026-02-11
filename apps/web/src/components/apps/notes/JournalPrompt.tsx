import clsx from 'clsx'
import { Sparkles, Lightbulb, Heart, Target, Palette } from 'lucide-react'

interface JournalPromptProps {
  prompt: string
  category?: 'gratitude' | 'reflection' | 'goals' | 'creativity' | string
  className?: string
}

const categoryConfig: Record<
  string,
  { icon: typeof Sparkles; gradient: string; badge: string }
> = {
  gratitude: {
    icon: Heart,
    gradient: 'from-rose-500/20 via-amber-500/20 to-orange-500/20',
    badge: 'bg-rose-500/10 text-rose-400 border-rose-500/20',
  },
  reflection: {
    icon: Lightbulb,
    gradient: 'from-amber-500/20 via-yellow-500/20 to-amber-500/20',
    badge: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
  },
  goals: {
    icon: Target,
    gradient: 'from-emerald-500/20 via-cyan-500/20 to-teal-500/20',
    badge: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
  },
  creativity: {
    icon: Palette,
    gradient: 'from-violet-500/20 via-purple-500/20 to-fuchsia-500/20',
    badge: 'bg-violet-500/10 text-violet-400 border-violet-500/20',
  },
}

const defaultConfig = {
  icon: Sparkles,
  gradient: 'from-amber-500/20 via-yellow-500/20 to-orange-500/20',
  badge: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
}

export function JournalPrompt({
  prompt,
  category,
  className,
}: JournalPromptProps) {
  const config = category ? (categoryConfig[category] ?? defaultConfig) : defaultConfig
  const Icon = config.icon

  return (
    <div
      className={clsx(
        'relative overflow-hidden rounded-xl',
        'bg-gradient-to-r',
        config.gradient,
        className,
      )}
    >
      {/* Gradient border effect */}
      <div className="absolute inset-0 rounded-xl border border-amber-500/20" />

      {/* Inner card */}
      <div className="relative bg-zinc-900/80 backdrop-blur-sm m-[1px] rounded-[11px] p-5">
        <div className="flex items-start gap-3">
          <div className="shrink-0 rounded-lg bg-amber-500/10 p-2">
            <Icon size={18} className="text-amber-400" />
          </div>

          <div className="flex flex-col gap-2.5 flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
                Journal Prompt
              </span>
              {category && (
                <span
                  className={clsx(
                    'inline-flex items-center px-1.5 py-0.5 text-[10px] font-medium rounded-full border',
                    config.badge,
                  )}
                >
                  {category}
                </span>
              )}
            </div>

            <p className="text-sm text-zinc-200 italic leading-relaxed">
              "{prompt}"
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
