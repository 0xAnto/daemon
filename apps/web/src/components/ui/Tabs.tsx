import { type ReactNode } from 'react'
import clsx from 'clsx'

interface Tab {
  id: string
  label: string
  icon?: ReactNode
}

interface TabsProps {
  tabs: Tab[]
  activeTab: string
  onTabChange: (id: string) => void
  children: ReactNode
  className?: string
}

export function Tabs({
  tabs,
  activeTab,
  onTabChange,
  children,
  className,
}: TabsProps) {
  return (
    <div className={clsx('flex flex-col', className)}>
      <div className="flex gap-1 border-b border-zinc-800 pb-px">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => onTabChange(tab.id)}
            className={clsx(
              'flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-t-lg',
              'transition-colors duration-150',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-daemon-500',
              activeTab === tab.id
                ? 'text-daemon-400 bg-zinc-800/50 border-b-2 border-daemon-500 -mb-px'
                : 'text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800/30',
            )}
          >
            {tab.icon && <span className="shrink-0">{tab.icon}</span>}
            {tab.label}
          </button>
        ))}
      </div>
      <div className="pt-4">
        {children}
      </div>
    </div>
  )
}
