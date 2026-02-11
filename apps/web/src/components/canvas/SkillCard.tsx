import {
  Dumbbell,
  NotebookPen,
  CalendarDays,
  HeartPulse,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import clsx from 'clsx'
import type { SkillInfo } from '@/types'

const iconMap: Record<string, LucideIcon> = {
  dumbbell: Dumbbell,
  'notebook-pen': NotebookPen,
  'calendar-days': CalendarDays,
  'heart-pulse': HeartPulse,
  wallet: Wallet,
}

interface SkillCardProps {
  skill: SkillInfo
  onClick: () => void
}

export function SkillCard({ skill, onClick }: SkillCardProps) {
  const Icon = iconMap[skill.icon] || Dumbbell

  return (
    <button
      onClick={onClick}
      className={clsx(
        'group relative flex flex-col items-start rounded-xl border bg-zinc-900/60 backdrop-blur-sm p-5',
        'hover:bg-zinc-800/80 transition-all duration-200 text-left w-full',
        'border-zinc-800 hover:border-zinc-700',
        'hover:shadow-lg'
      )}
      style={{ '--skill-color': skill.color } as React.CSSProperties}
    >
      {/* Icon */}
      <div
        className="h-10 w-10 rounded-lg flex items-center justify-center mb-3"
        style={{ backgroundColor: `${skill.color}15`, border: `1px solid ${skill.color}30` }}
      >
        <Icon className="h-5 w-5" style={{ color: skill.color }} />
      </div>

      {/* Name + badge */}
      <div className="flex items-center gap-2 mb-1">
        <h3 className="text-sm font-semibold text-zinc-200 group-hover:text-white transition-colors">
          {skill.name}
        </h3>
        <span
          className={clsx(
            'text-[10px] font-medium px-1.5 py-0.5 rounded-full',
            skill.status === 'active'
              ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
              : 'bg-zinc-700/50 text-zinc-400 border border-zinc-600/30'
          )}
        >
          {skill.status === 'active' ? 'Active' : 'Preview'}
        </span>
      </div>

      {/* Description */}
      <p className="text-xs text-zinc-500 leading-relaxed">
        {skill.description}
      </p>

      {/* Hover glow */}
      <div
        className="absolute inset-0 rounded-xl opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none"
        style={{
          background: `radial-gradient(400px circle at 50% 50%, ${skill.color}08, transparent 70%)`,
        }}
      />
    </button>
  )
}
