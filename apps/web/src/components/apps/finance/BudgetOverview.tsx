import clsx from 'clsx'
import {
  Wallet,
  ShoppingCart,
  Home,
  Car,
  UtensilsCrossed,
  Zap,
  Gamepad2,
  Heart,
  GraduationCap,
  Plane,
  type LucideIcon,
} from 'lucide-react'

interface BudgetCategory {
  name: string
  spent: number
  budget: number
  icon?: string
  color?: string
}

interface BudgetOverviewProps {
  title?: string
  categories: BudgetCategory[]
  currency?: string
  className?: string
}

const iconMap: Record<string, LucideIcon> = {
  wallet: Wallet,
  shopping: ShoppingCart,
  home: Home,
  car: Car,
  food: UtensilsCrossed,
  utilities: Zap,
  entertainment: Gamepad2,
  health: Heart,
  education: GraduationCap,
  travel: Plane,
}

function formatCurrency(amount: number, currency: string): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount)
}

function getProgressColor(percent: number): string {
  if (percent >= 100) return 'bg-red-500'
  if (percent >= 85) return 'bg-amber-500'
  if (percent >= 60) return 'bg-violet-500'
  return 'bg-violet-500'
}

function getProgressGlow(percent: number): string {
  if (percent >= 100) return 'shadow-red-500/20'
  if (percent >= 85) return 'shadow-amber-500/20'
  return ''
}

export function BudgetOverview({
  title = 'Budget',
  categories,
  currency = 'USD',
  className,
}: BudgetOverviewProps) {
  const isEmpty = !categories || categories.length === 0

  const totalSpent = categories.reduce((sum, c) => sum + c.spent, 0)
  const totalBudget = categories.reduce((sum, c) => sum + c.budget, 0)
  const totalPercent = totalBudget > 0 ? (totalSpent / totalBudget) * 100 : 0

  return (
    <div
      className={clsx(
        'bg-zinc-900 border border-zinc-800 rounded-xl p-5',
        className,
      )}
    >
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-medium text-zinc-300">{title}</h3>
        {!isEmpty && (
          <span className="text-xs text-zinc-500">
            {formatCurrency(totalSpent, currency)} / {formatCurrency(totalBudget, currency)}
          </span>
        )}
      </div>

      {/* Total progress bar */}
      {!isEmpty && (
        <div className="mb-5">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs text-zinc-400">Total spending</span>
            <span
              className={clsx(
                'text-xs font-medium tabular-nums',
                totalPercent >= 100
                  ? 'text-red-400'
                  : totalPercent >= 85
                    ? 'text-amber-400'
                    : 'text-violet-400',
              )}
            >
              {Math.round(totalPercent)}%
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-zinc-800 overflow-hidden">
            <div
              className={clsx(
                'h-full rounded-full transition-all duration-700 ease-out',
                getProgressColor(totalPercent),
              )}
              style={{ width: `${Math.min(100, totalPercent)}%` }}
            />
          </div>
        </div>
      )}

      {isEmpty ? (
        <div className="flex flex-col items-center justify-center py-10 text-center">
          <Wallet size={28} className="text-zinc-600 mb-3" />
          <p className="text-sm text-zinc-400">No budget categories</p>
          <p className="text-xs text-zinc-500 mt-1">
            Set up your budget to track spending.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {categories.map((cat, i) => {
            const percent = cat.budget > 0 ? (cat.spent / cat.budget) * 100 : 0
            const Icon = cat.icon ? (iconMap[cat.icon] ?? Wallet) : Wallet
            const remaining = cat.budget - cat.spent
            const isOver = remaining < 0

            return (
              <div
                key={i}
                className="flex items-center gap-3 p-2.5 rounded-lg bg-zinc-800/30"
              >
                <div
                  className="rounded-lg p-2 shrink-0 bg-violet-500/10"
                  style={cat.color ? { backgroundColor: `${cat.color}15` } : undefined}
                >
                  <Icon
                    size={14}
                    className="text-violet-400"
                    style={cat.color ? { color: cat.color } : undefined}
                  />
                </div>

                <div className="flex flex-col gap-1.5 flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-zinc-300 truncate">
                      {cat.name}
                    </span>
                    <span
                      className={clsx(
                        'text-xs font-medium tabular-nums shrink-0',
                        isOver ? 'text-red-400' : 'text-zinc-400',
                      )}
                    >
                      {formatCurrency(cat.spent, currency)}
                      <span className="text-zinc-600">
                        {' '}/ {formatCurrency(cat.budget, currency)}
                      </span>
                    </span>
                  </div>

                  <div className="h-1.5 w-full rounded-full bg-zinc-800 overflow-hidden">
                    <div
                      className={clsx(
                        'h-full rounded-full transition-all duration-500 ease-out shadow-sm',
                        getProgressColor(percent),
                        getProgressGlow(percent),
                      )}
                      style={{
                        width: `${Math.min(100, percent)}%`,
                        ...(cat.color && percent < 85 ? { backgroundColor: cat.color } : {}),
                      }}
                    />
                  </div>

                  <span
                    className={clsx(
                      'text-[10px]',
                      isOver ? 'text-red-400' : 'text-zinc-500',
                    )}
                  >
                    {isOver
                      ? `${formatCurrency(Math.abs(remaining), currency)} over budget`
                      : `${formatCurrency(remaining, currency)} remaining`}
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
